"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { categorizeRemote } from "@/lib/ai-client";
import {
  MAX_PARALLEL_CATEGORIZATIONS,
  REFRESH_MIN_GAP_MS,
  SYNC_DEBOUNCE_MS,
  SYNC_RETRY_MS,
} from "@/lib/constants";
import { acknowledge, applyOutbox, enqueue, nextSeq } from "@/lib/outbox";
import * as repo from "@/lib/supabase/expenses-repo";
import { buildTransaction, loadUserCache, saveUserCache } from "@/lib/transactions";
import type { NewOutboxOp, OutboxOp, SyncStatus, Transaction, TransactionInput } from "@/lib/types";

interface Options {
  userId: string | null;
  cloud: boolean;
  getToken: () => Promise<string | null>;
  onError: (message: string) => void;
}

const isOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;

/**
 * The user's transactions with:
 *  - optimistic updates — every change shows instantly and is cached on device,
 *  - an outbox of pending changes, flushed to Supabase in the background
 *    (retries when offline / on failure, refreshes when the app comes back),
 *  - keyword category now, AI category from /api/categorize in the background.
 *
 * sync: "local" | "loading" | "saving" | "saved" | "offline" | "error"
 */
export const useTransactions = ({ userId, cloud, getToken, onError }: Options) => {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [sync, setSync] = useState<SyncStatus>(cloud ? "loading" : "local");
  const [aiTick, setAiTick] = useState(0);

  const latestRef = useRef<Transaction[]>([]);
  const outboxRef = useRef<OutboxOp[]>([]);
  const ownerRef = useRef<string | null>(null);
  const loadedRef = useRef(false);
  const chainRef = useRef<Promise<void>>(Promise.resolve());
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastRefreshRef = useRef(0);
  const erroredRef = useRef(false);
  const inFlightRef = useRef(new Set<string>());
  const callbacksRef = useRef({ getToken, onError });
  useEffect(() => {
    callbacksRef.current = { getToken, onError };
  });

  const persist = useCallback(() => {
    if (ownerRef.current) saveUserCache(ownerRef.current, latestRef.current, outboxRef.current);
  }, []);

  const commit = useCallback(
    (next: Transaction[]) => {
      latestRef.current = next;
      setTransactions(next);
      persist();
    },
    [persist]
  );

  // All network work runs one at a time so a refresh never races a save.
  const run = useCallback((task: () => Promise<void>) => {
    chainRef.current = chainRef.current.then(task).catch(() => {});
    return chainRef.current;
  }, []);

  const fail = useCallback((err: unknown, owner: string) => {
    if (ownerRef.current !== owner) return;
    setSync(isOffline() ? "offline" : "error");
    if (!erroredRef.current && !isOffline()) {
      callbacksRef.current.onError(
        `Sync problem: ${err instanceof Error ? err.message : "unknown"}. Will retry.`
      );
    }
    erroredRef.current = true;
  }, []);

  const scheduleRetryRef = useRef<() => void>(() => {});
  const scheduleFlushRef = useRef<(delay?: number) => void>(() => {});

  const flush = useCallback(async () => {
    const owner = ownerRef.current;
    if (!cloud || !owner || !loadedRef.current) return;
    const batch = outboxRef.current;
    if (!batch.length) {
      setSync("saved");
      return;
    }
    setSync("saving");
    try {
      await repo.upsertMany(
        batch.flatMap((o) => (o.kind === "upsert" ? [o.tx] : []))
      );
      await repo.deleteMany(batch.flatMap((o) => (o.kind === "delete" ? [o.id] : [])));
      if (ownerRef.current !== owner) return;
      outboxRef.current = acknowledge(outboxRef.current, batch);
      persist();
      erroredRef.current = false;
      setSync(outboxRef.current.length ? "saving" : "saved");
    } catch (err) {
      fail(err, owner);
      scheduleRetryRef.current();
    }
  }, [cloud, persist, fail]);

  const refresh = useCallback(async () => {
    const owner = ownerRef.current;
    if (!cloud || !owner) return;
    try {
      const rows = await repo.fetchAll();
      if (ownerRef.current !== owner) return;
      lastRefreshRef.current = Date.now();
      // Server rows + pending local changes = what the user should see.
      commit(applyOutbox(rows, outboxRef.current));
      loadedRef.current = true;
      erroredRef.current = false;
      setSync(outboxRef.current.length ? "saving" : "saved");
    } catch (err) {
      fail(err, owner);
      scheduleRetryRef.current();
    }
  }, [cloud, commit, fail]);

  const scheduleFlush = useCallback(
    (delay: number = SYNC_DEBOUNCE_MS) => {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = setTimeout(() => {
        run(flush).then(() => {
          // Changes made while this batch was in flight go out next.
          if (loadedRef.current && outboxRef.current.length && !erroredRef.current) {
            scheduleFlushRef.current();
          }
        });
      }, delay);
    },
    [run, flush]
  );

  useEffect(() => {
    scheduleFlushRef.current = scheduleFlush;
    scheduleRetryRef.current = () => {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = setTimeout(() => {
        void run(loadedRef.current ? flush : refresh).then(() => {
          if (loadedRef.current && outboxRef.current.length) scheduleFlush(0);
        });
      }, SYNC_RETRY_MS);
    };
  }, [run, flush, refresh, scheduleFlush]);

  // Switch to the current user's data: cache first (instant), then server.
  // This effect synchronizes React state with external stores (per-user device
  // cache + Supabase) whenever the user changes, so setState here is intended.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    clearTimeout(flushTimerRef.current);
    clearTimeout(retryTimerRef.current);
    ownerRef.current = userId;
    // Fresh queue per user: the previous user's in-flight work can't block
    // this one, and it ignores its own results once the owner changed.
    chainRef.current = Promise.resolve();
    loadedRef.current = false;
    erroredRef.current = false;
    if (!userId) {
      outboxRef.current = [];
      commit([]);
      setSync(cloud ? "loading" : "local");
      return;
    }

    const cache = loadUserCache(userId);
    outboxRef.current = cloud ? cache.outbox : [];
    commit(cache.transactions);

    if (!cloud) {
      setSync("local");
      return;
    }
    setSync("loading");
    run(refresh).then(() => {
      if (loadedRef.current && outboxRef.current.length) scheduleFlush(0);
    });
  }, [userId, cloud, commit, run, refresh, scheduleFlush]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Retry when back online; refresh when the app returns to the foreground.
  useEffect(() => {
    if (!cloud) return undefined;
    const onOnline = () => {
      run(loadedRef.current ? flush : refresh).then(() => {
        if (outboxRef.current.length) scheduleFlush(0);
      });
    };
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastRefreshRef.current < REFRESH_MIN_GAP_MS) return;
      run(refresh).then(() => outboxRef.current.length && scheduleFlush(0));
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
      clearTimeout(flushTimerRef.current);
      clearTimeout(retryTimerRef.current);
    };
  }, [cloud, run, flush, refresh, scheduleFlush]);

  /** Records a change for the server (no-op in device-only mode). */
  const record = useCallback(
    (op: NewOutboxOp) => {
      if (!cloud) return;
      outboxRef.current = enqueue(outboxRef.current, op, nextSeq(outboxRef.current));
      persist();
      setSync("saving");
      scheduleFlush();
    },
    [cloud, persist, scheduleFlush]
  );

  const replace = useCallback(
    (tx: Transaction) => {
      commit(latestRef.current.map((t) => (t.id === tx.id ? tx : t)));
      record({ kind: "upsert", tx });
    },
    [commit, record]
  );

  // Background AI categorization of "pending" transactions.
  useEffect(() => {
    const inFlight = inFlightRef.current;
    const owner = ownerRef.current;
    const pending = transactions.filter(
      (t) => t.categoryStatus === "pending" && !inFlight.has(t.id)
    );
    if (!pending.length || !owner) return;

    if (!cloud) {
      // No AI backend in device-only mode: keep the keyword category.
      commit(
        latestRef.current.map((t) => (t.categoryStatus === "pending" ? { ...t, categoryStatus: "done" } : t))
      );
      return;
    }

    const slots = Math.max(0, MAX_PARALLEL_CATEGORIZATIONS - inFlight.size);
    pending.slice(0, slots).forEach((tx) => {
      inFlight.add(tx.id);
      callbacksRef.current
        .getToken()
        .then((token) => categorizeRemote(tx, token))
        .then((category) => {
          if (ownerRef.current !== owner) return;
          const current = latestRef.current.find((t) => t.id === tx.id);
          // Skip if deleted, edited meanwhile, or the user picked a category.
          const stale =
            !current ||
            current.categoryStatus !== "pending" ||
            current.title !== tx.title ||
            current.type !== tx.type;
          if (stale) return;
          const done: Transaction = { ...current, categoryStatus: "done", updatedAt: Date.now() };
          replace(category ? { ...done, category, categorySource: "ai" } : done);
        })
        .catch(() => {})
        .finally(() => {
          inFlight.delete(tx.id);
          setAiTick((n) => n + 1);
        });
    });
  }, [transactions, cloud, aiTick, commit, replace]);

  const addTransaction = useCallback(
    (input: TransactionInput) => {
      const tx = buildTransaction(input);
      commit([tx, ...latestRef.current]);
      record({ kind: "upsert", tx });
      return tx;
    },
    [commit, record]
  );

  const updateTransaction = useCallback(
    (id: string, input: TransactionInput) => {
      const t = latestRef.current.find((x) => x.id === id);
      if (!t) return;
      const next = buildTransaction(input, t);
      const keepCategory =
        !input.category &&
        t.categorySource !== "manual" &&
        t.title === next.title &&
        t.type === next.type;
      replace(
        keepCategory
          ? { ...next, category: t.category, categorySource: t.categorySource, categoryStatus: t.categoryStatus }
          : next
      );
    },
    [replace]
  );

  const removeTransaction = useCallback(
    (id: string) => {
      const removed = latestRef.current.find((t) => t.id === id) || null;
      commit(latestRef.current.filter((t) => t.id !== id));
      record({ kind: "delete", id });
      return removed;
    },
    [commit, record]
  );

  const restoreTransaction = useCallback(
    (tx: Transaction) => {
      if (latestRef.current.some((t) => t.id === tx.id)) return;
      const restored = { ...tx, updatedAt: Date.now() };
      commit([restored, ...latestRef.current]);
      record({ kind: "upsert", tx: restored });
    },
    [commit, record]
  );

  /** Deletes every entry of a space (when the space itself is deleted). Returns how many. */
  const removeSpaceTransactions = useCallback(
    (spaceId: string) => {
      const doomed = latestRef.current.filter((t) => t.spaceId === spaceId);
      if (!doomed.length) return 0;
      commit(latestRef.current.filter((t) => t.spaceId !== spaceId));
      doomed.forEach((t) => record({ kind: "delete", id: t.id }));
      return doomed.length;
    },
    [commit, record]
  );

  /**
   * Adds entries from another (guest) account with fresh ids.
   * spaceIds maps the guest's space ids to the imported copies; entries of an
   * unknown space land in Personal so nothing goes missing.
   */
  const importTransactions = useCallback(
    (list: Transaction[], spaceIds: ReadonlyMap<string, string> = new Map()) => {
      const now = Date.now();
      const copies = list.map((t) => {
        const spaceId = (t.spaceId && spaceIds.get(t.spaceId)) || null;
        return { ...t, id: crypto.randomUUID(), updatedAt: now, spaceId };
      });
      commit([...copies, ...latestRef.current]);
      copies.forEach((tx) => record({ kind: "upsert", tx }));
      return copies.length;
    },
    [commit, record]
  );

  const retrySync = useCallback(() => {
    erroredRef.current = false;
    run(loadedRef.current ? flush : refresh).then(() => {
      if (outboxRef.current.length) scheduleFlush(0);
    });
  }, [run, flush, refresh, scheduleFlush]);

  return {
    transactions,
    sync,
    addTransaction,
    updateTransaction,
    removeTransaction,
    restoreTransaction,
    removeSpaceTransactions,
    importTransactions,
    retrySync,
  };
};
