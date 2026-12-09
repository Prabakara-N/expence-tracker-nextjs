"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { REFRESH_MIN_GAP_MS, SYNC_DEBOUNCE_MS, SYNC_RETRY_MS } from "@/lib/constants";
import { acknowledge, nextSeq } from "@/lib/outbox";
import { applySpaceOutbox, buildSpace, enqueueSpaceOp, loadSpacesCache, saveSpacesCache } from "@/lib/spaces";
import * as repo from "@/lib/supabase/spaces-repo";
import type { NewSpaceOutboxOp, Space, SpaceInput, SpaceOutboxOp, SyncStatus } from "@/lib/types";

interface Options {
  userId: string | null;
  cloud: boolean;
  onError: (message: string) => void;
}

const isOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;
const byCreated = (a: Space, b: Space) => a.createdAt - b.createdAt;

/**
 * The user's spaces (trip, family, friends…), with the same offline-first
 * model as useTransactions: instant local changes, cached on device, and an
 * outbox flushed to Supabase in the background.
 */
export const useSpaces = ({ userId, cloud, onError }: Options) => {
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [sync, setSync] = useState<SyncStatus>(cloud ? "loading" : "local");

  const latestRef = useRef<Space[]>([]);
  const outboxRef = useRef<SpaceOutboxOp[]>([]);
  const ownerRef = useRef<string | null>(null);
  const loadedRef = useRef(false);
  const erroredRef = useRef(false);
  const chainRef = useRef<Promise<void>>(Promise.resolve());
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lastRefreshRef = useRef(0);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  });

  const persist = useCallback(() => {
    if (ownerRef.current) saveSpacesCache(ownerRef.current, latestRef.current, outboxRef.current);
  }, []);

  const commit = useCallback(
    (next: Space[]) => {
      latestRef.current = [...next].sort(byCreated);
      setSpaces(latestRef.current);
      persist();
    },
    [persist]
  );

  // One network task at a time so a refresh never races a save.
  const run = useCallback((task: () => Promise<void>) => {
    chainRef.current = chainRef.current.then(task).catch(() => {});
    return chainRef.current;
  }, []);

  const scheduleRetryRef = useRef<() => void>(() => {});

  const fail = useCallback((err: unknown, owner: string) => {
    if (ownerRef.current !== owner) return;
    setSync(isOffline() ? "offline" : "error");
    if (!erroredRef.current && !isOffline()) {
      onErrorRef.current(`Couldn't sync spaces: ${err instanceof Error ? err.message : "unknown"}. Will retry.`);
    }
    erroredRef.current = true;
    scheduleRetryRef.current();
  }, []);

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
      await repo.upsertMany(batch.flatMap((o) => (o.kind === "upsert" ? [o.space] : [])));
      await repo.deleteMany(batch.flatMap((o) => (o.kind === "delete" ? [o.id] : [])));
      if (ownerRef.current !== owner) return;
      outboxRef.current = acknowledge(outboxRef.current, batch);
      persist();
      erroredRef.current = false;
      setSync(outboxRef.current.length ? "saving" : "saved");
    } catch (err) {
      fail(err, owner);
    }
  }, [cloud, persist, fail]);

  const refresh = useCallback(async () => {
    const owner = ownerRef.current;
    if (!cloud || !owner) return;
    try {
      const rows = await repo.fetchAll();
      if (ownerRef.current !== owner) return;
      lastRefreshRef.current = Date.now();
      commit(applySpaceOutbox(rows, outboxRef.current));
      loadedRef.current = true;
      erroredRef.current = false;
      setSync(outboxRef.current.length ? "saving" : "saved");
    } catch (err) {
      fail(err, owner);
    }
  }, [cloud, commit, fail]);

  /** Loads if needed, then sends anything pending (looping while new changes arrive). */
  const sync_ = useCallback(async () => {
    await run(loadedRef.current ? flush : refresh);
    while (loadedRef.current && outboxRef.current.length && !erroredRef.current) {
      const before = outboxRef.current;
      await run(flush);
      if (outboxRef.current === before) break;
    }
  }, [run, flush, refresh]);

  const scheduleFlush = useCallback(
    (delay: number = SYNC_DEBOUNCE_MS) => {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = setTimeout(() => void sync_(), delay);
    },
    [sync_]
  );

  useEffect(() => {
    scheduleRetryRef.current = () => {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = setTimeout(() => void sync_(), SYNC_RETRY_MS);
    };
  }, [sync_]);

  // Switch to the current user's spaces: cache first (instant), then server.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    clearTimeout(flushTimerRef.current);
    clearTimeout(retryTimerRef.current);
    ownerRef.current = userId;
    chainRef.current = Promise.resolve();
    loadedRef.current = false;
    erroredRef.current = false;
    if (!userId) {
      outboxRef.current = [];
      commit([]);
      setSync(cloud ? "loading" : "local");
      return;
    }
    const cache = loadSpacesCache(userId);
    outboxRef.current = cloud ? cache.outbox : [];
    commit(cache.spaces);
    if (!cloud) {
      setSync("local");
      return;
    }
    setSync("loading");
    void sync_();
  }, [userId, cloud, commit, sync_]);
  /* eslint-enable react-hooks/set-state-in-effect */

  // Retry when back online; refresh when the app returns to the foreground.
  useEffect(() => {
    if (!cloud) return undefined;
    const onOnline = () => void sync_();
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastRefreshRef.current < REFRESH_MIN_GAP_MS) return;
      void run(refresh).then(() => outboxRef.current.length && scheduleFlush(0));
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
      clearTimeout(flushTimerRef.current);
      clearTimeout(retryTimerRef.current);
    };
  }, [cloud, run, refresh, sync_, scheduleFlush]);

  const record = useCallback(
    (op: NewSpaceOutboxOp) => {
      if (!cloud) return;
      outboxRef.current = enqueueSpaceOp(outboxRef.current, op, nextSeq(outboxRef.current));
      persist();
      setSync("saving");
      scheduleFlush();
    },
    [cloud, persist, scheduleFlush]
  );

  const addSpace = useCallback(
    (input: SpaceInput) => {
      const space = buildSpace(input);
      commit([...latestRef.current, space]);
      record({ kind: "upsert", space });
      return space;
    },
    [commit, record]
  );

  const updateSpace = useCallback(
    (id: string, input: SpaceInput) => {
      const current = latestRef.current.find((s) => s.id === id);
      if (!current) return;
      const space = buildSpace(input, current);
      commit(latestRef.current.map((s) => (s.id === id ? space : s)));
      record({ kind: "upsert", space });
    },
    [commit, record]
  );

  const removeSpace = useCallback(
    (id: string) => {
      commit(latestRef.current.filter((s) => s.id !== id));
      record({ kind: "delete", id });
    },
    [commit, record]
  );

  /** Copies another (guest) account's spaces with fresh ids; returns old id → new id. */
  const importSpaces = useCallback(
    (list: Space[]) => {
      const now = Date.now();
      const ids = new Map<string, string>();
      const copies = list.map((s) => {
        const copy = { ...s, id: crypto.randomUUID(), updatedAt: now };
        ids.set(s.id, copy.id);
        return copy;
      });
      commit([...latestRef.current, ...copies]);
      copies.forEach((space) => record({ kind: "upsert", space }));
      return ids;
    },
    [commit, record]
  );

  const retrySync = useCallback(() => {
    erroredRef.current = false;
    void sync_();
  }, [sync_]);

  return { spaces, sync, addSpace, updateSpace, removeSpace, importSpaces, retrySync };
};
