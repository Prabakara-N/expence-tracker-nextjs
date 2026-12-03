"use client";

import { Plus } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { AccountDrawer } from "@/components/expense/account-drawer";
import { AppHeader } from "@/components/expense/app-header";
import { CategoryChart } from "@/components/expense/category-chart";
import { PeriodPicker } from "@/components/expense/period-picker";
import { SummaryCard } from "@/components/expense/summary-card";
import { TransactionDrawer } from "@/components/expense/transaction-drawer";
import { TransactionList } from "@/components/expense/transaction-list";
import { TrendChart } from "@/components/expense/trend-chart";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/use-auth";
import { useTransactions } from "@/hooks/use-transactions";
import { getCategory } from "@/lib/categories";
import { getPeriodRange } from "@/lib/date";
import { filterByRange, getCategoryBreakdown, getTotals, getTrend } from "@/lib/stats";
import { buildTitleSuggestions } from "@/lib/suggestions";
import { type EmailMode, sendEmailLink, signOut } from "@/lib/supabase/auth";
import {
  continueAfterRedirectError,
  continueWithGoogle,
  resolvePending,
  savePending,
  takeRedirectError,
} from "@/lib/supabase/oauth";
import { clearUserCache, loadUserCache } from "@/lib/transactions";
import type { PeriodId, Transaction, TransactionInput, TxType } from "@/lib/types";

type Sheet = null | "add" | "account" | Transaction;

const noopSubscribe = () => () => {};
/** true only in the browser — the app's data lives on the device, so render after hydration. */
const useIsClient = () => useSyncExternalStore(noopSubscribe, () => true, () => false);

function BootScreen({ error, onRetry }: { error?: string; onRetry?: () => void }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 px-4 pt-6">
      {error ? (
        <div className="grid min-h-[70dvh] place-items-center text-center">
          <div className="flex flex-col items-center gap-4">
            <Image src="/favicon.svg" alt="" width={64} height={64} unoptimized />
            <p className="max-w-xs text-sm text-muted-foreground">{error}</p>
            <Button onClick={onRetry}>Try again</Button>
          </div>
        </div>
      ) : (
        <>
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-36 w-full rounded-3xl" />
          <Skeleton className="h-60 w-full rounded-xl" />
          <Skeleton className="h-80 w-full rounded-xl" />
        </>
      )}
    </div>
  );
}

function Dashboard() {
  const auth = useAuth();
  const [period, setPeriod] = useState<PeriodId>("week");
  const [offset, setOffset] = useState(0);
  const [breakdownType, setBreakdownType] = useState<TxType>("expense");
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);

  const onError = useCallback((msg: string) => toast.error(msg), []);
  const {
    transactions,
    sync,
    addTransaction,
    updateTransaction,
    removeTransaction,
    restoreTransaction,
    importTransactions,
    retrySync,
  } = useTransactions({ userId: auth.userId, cloud: auth.cloud, getToken: auth.getToken, onError });

  // A failed Google redirect (cancelled, or the Google account already exists).
  useEffect(() => {
    if (!auth.cloud) return;
    const err = takeRedirectError();
    if (!err) return;
    continueAfterRedirectError(err)
      .then((msg) => msg && toast.error(msg))
      .catch((e: Error) => toast.error(`Google sign-in failed: ${e.message}`));
  }, [auth.cloud]);

  // Signing in to a different, existing account (email link or Google) switches
  // users; bring this device's guest entries along so nothing is lost.
  useEffect(() => {
    if (!auth.userId || !auth.cloud) return;
    const result = resolvePending(auth.userId, auth.isAnonymous);
    if (!result) return;
    if (result.kind === "linked") {
      toast.success("Account connected — your data is now safe");
      return;
    }
    if (result.kind === "signed-in") {
      toast.success("Signed in");
      return;
    }
    const guestEntries = loadUserCache(result.from).transactions;
    clearUserCache(result.from);
    if (guestEntries.length) {
      const n = importTransactions(guestEntries);
      toast.success(`Signed in · added ${n} ${n === 1 ? "entry" : "entries"} from this device`);
    } else {
      toast.success("Signed in");
    }
  }, [auth.userId, auth.isAnonymous, auth.cloud, importTransactions]);

  const range = useMemo(() => getPeriodRange(period, offset), [period, offset]);
  const inPeriod = useMemo(() => filterByRange(transactions, range), [transactions, range]);
  const totals = useMemo(() => getTotals(inPeriod), [inPeriod]);
  const breakdown = useMemo(() => getCategoryBreakdown(inPeriod, breakdownType), [inPeriod, breakdownType]);
  const trend = useMemo(() => getTrend(inPeriod, range.buckets, "expense"), [inPeriod, range]);
  const listed = useMemo(
    () => (categoryFilter ? inPeriod.filter((t) => t.category === categoryFilter) : inPeriod),
    [inPeriod, categoryFilter]
  );

  // From all entries, not just this period, so habits from earlier months still help.
  const titleSuggestions = useMemo(() => buildTitleSuggestions(transactions), [transactions]);

  const editing = sheet && typeof sheet === "object" ? sheet : null;
  const closeSheet = () => setSheet(null);

  const handleSave = (input: TransactionInput) => {
    if (editing) {
      updateTransaction(editing.id, input);
      toast.success("Entry updated");
    } else {
      addTransaction(input);
      toast.success(input.type === "expense" ? "Expense added" : "Income added");
    }
    setSheet(null);
  };

  const handleDelete = (tx: Transaction) => {
    const removed = removeTransaction(tx.id);
    setSheet(null);
    if (removed) {
      toast("Entry deleted", { action: { label: "Undo", onClick: () => restoreTransaction(removed) } });
    }
  };

  // The link is opened later (often in a new tab), so remember what this sign-in means
  // for the guest entries on this device; resolvePending finishes it after the redirect.
  const handleSendLink = async (email: string): Promise<EmailMode> => {
    const mode = await sendEmailLink(email, auth.isAnonymous);
    savePending(auth.userId, mode);
    return mode;
  };

  const handleGoogle = async () => {
    try {
      await continueWithGoogle(auth.userId, auth.isAnonymous); // navigates away to Google
    } catch (err) {
      toast.error(`Google sign-in failed: ${err instanceof Error ? err.message : "unknown error"}`);
    }
  };

  const handleSignOut = async () => {
    if (!window.confirm("Sign out? Your entries stay safe in your account.")) return;
    const { userId } = auth;
    try {
      await signOut();
      if (userId) clearUserCache(userId);
      setSheet(null);
      toast("Signed out");
    } catch (err) {
      toast.error(`Couldn't sign out: ${err instanceof Error ? err.message : "unknown error"}`);
    }
  };

  if (!auth.userId) {
    return auth.status === "error" ? <BootScreen error={auth.error} onRetry={auth.retry} /> : <BootScreen />;
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col gap-4 px-4 pb-[calc(env(safe-area-inset-bottom)+7rem)]">
      <AppHeader
        sync={sync}
        initial={auth.email && !auth.isAnonymous ? auth.email[0].toUpperCase() : ""}
        avatarUrl={auth.avatarUrl}
        onRetry={retrySync}
        onOpenAccount={() => setSheet("account")}
      />
      <PeriodPicker
        period={period}
        offset={offset}
        label={range.label}
        onPeriodChange={(p) => {
          setPeriod(p);
          setOffset(0);
          setCategoryFilter(null);
        }}
        onOffsetChange={(o) => {
          setOffset(Math.min(0, o));
          setCategoryFilter(null);
        }}
      />
      <SummaryCard totals={totals} count={inPeriod.length} />
      <TrendChart points={trend} />
      <CategoryChart
        type={breakdownType}
        items={breakdown}
        selected={categoryFilter}
        onTypeChange={(t) => {
          setBreakdownType(t);
          setCategoryFilter(null);
        }}
        onSelect={setCategoryFilter}
      />
      <TransactionList
        transactions={listed}
        filterLabel={categoryFilter ? getCategory(categoryFilter).label : null}
        onClearFilter={() => setCategoryFilter(null)}
        onSelect={setSheet}
      />

      <Button
        size="icon"
        onClick={() => setSheet("add")}
        aria-label="Add entry"
        className="fixed right-[max(1.25rem,calc(50%-16.5rem))] bottom-[calc(env(safe-area-inset-bottom)+1.5rem)] z-30 size-15 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-xl shadow-indigo-500/40 active:scale-95 [&_svg:not([class*='size-'])]:size-7"
      >
        <Plus />
      </Button>

      <TransactionDrawer
        open={sheet === "add" || Boolean(editing)}
        onOpenChange={(o) => !o && closeSheet()}
        editing={editing}
        suggestions={titleSuggestions}
        onSave={handleSave}
        onDelete={handleDelete}
      />
      <AccountDrawer
        open={sheet === "account"}
        onOpenChange={(o) => !o && closeSheet()}
        auth={auth}
        onSendLink={handleSendLink}
        onGoogle={handleGoogle}
        onSignOut={handleSignOut}
      />
    </div>
  );
}

export function ExpenseApp() {
  const isClient = useIsClient();
  return isClient ? <Dashboard /> : <BootScreen />;
}
