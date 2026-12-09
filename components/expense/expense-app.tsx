"use client";

import { Plus } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { AccountDrawer } from "@/components/expense/account-drawer";
import { AppHeader } from "@/components/expense/app-header";
import { InsightsDrawer } from "@/components/expense/insights-drawer";
import { CategoryChart } from "@/components/expense/category-chart";
import { PeriodPicker } from "@/components/expense/period-picker";
import { SpaceBreakdown } from "@/components/expense/space-breakdown";
import { SpaceFormDrawer } from "@/components/expense/space-form-drawer";
import { SpacesDrawer, type SpaceView } from "@/components/expense/spaces-drawer";
import { SummaryCard } from "@/components/expense/summary-card";
import { TransactionDrawer } from "@/components/expense/transaction-drawer";
import { TransactionList } from "@/components/expense/transaction-list";
import { TrendChart } from "@/components/expense/trend-chart";
import { TripBudgetCard } from "@/components/expense/trip-summary";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/use-auth";
import { useSpaces } from "@/hooks/use-spaces";
import { useTransactions } from "@/hooks/use-transactions";
import { getCategory } from "@/lib/categories";
import { buildSummaryInput } from "@/lib/ai-summary";
import { getPeriodRange } from "@/lib/date";
import { comparePeriods, describeComparison, previousLabel } from "@/lib/insights";
import { EMPTY_FILTERS, type Filters, filterTransactions, isFiltering } from "@/lib/search";
import {
  ALL_SPACES,
  combineSync,
  filterBySpace,
  getSpaceBreakdown,
  loadActiveSpace,
  loadSpacesCache,
  PERSONAL,
  saveActiveSpace,
} from "@/lib/spaces";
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
import type { PeriodId, Space, SpaceInput, Transaction, TransactionInput, TxType } from "@/lib/types";

type Sheet = null | "add" | "account" | "insights" | Transaction;
/** The space list, the new-space form, or the space being edited. */
type SpaceSheet = null | "list" | "new" | Space;

const ALL_VIEW = { emoji: "📊", name: "All spaces" };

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
  const [period, setPeriod] = useState<PeriodId>("month");
  const [offset, setOffset] = useState(0);
  const [breakdownType, setBreakdownType] = useState<TxType>("expense");
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [spaceSheet, setSpaceSheet] = useState<SpaceSheet>(null);
  const [picked, setPicked] = useState<{ userId: string | null; view: SpaceView } | null>(null);

  const onError = useCallback((msg: string) => toast.error(msg), []);
  const {
    transactions,
    sync,
    addTransaction,
    updateTransaction,
    removeTransaction,
    restoreTransaction,
    removeSpaceTransactions,
    importTransactions,
    retrySync,
  } = useTransactions({ userId: auth.userId, cloud: auth.cloud, getToken: auth.getToken, onError });
  const spacesState = useSpaces({ userId: auth.userId, cloud: auth.cloud, onError });
  const { spaces, addSpace, updateSpace, removeSpace, importSpaces } = spacesState;
  const syncStatus = combineSync(sync, spacesState.sync);
  const retryAll = () => {
    retrySync();
    spacesState.retrySync();
  };

  // Which space is on screen: the user's pick, else what they last viewed on this device.
  const storedView = useMemo(() => (auth.userId ? loadActiveSpace(auth.userId) : null), [auth.userId]);
  const rawView = picked && picked.userId === auth.userId ? picked.view : storedView;
  // A deleted (or not yet loaded) space falls back to Personal.
  const view: SpaceView =
    rawView === null || rawView === ALL_SPACES || spaces.some((x) => x.id === rawView) ? rawView : null;
  const activeSpace = spaces.find((x) => x.id === view) ?? null;
  const isTrip = activeSpace?.kind === "trip";
  const isAll = view === ALL_SPACES;

  const selectView = (next: SpaceView) => {
    setPicked({ userId: auth.userId, view: next });
    if (auth.userId) saveActiveSpace(auth.userId, next);
    setCategoryFilter(null);
    setFilters(EMPTY_FILTERS);
    setSpaceSheet(null);
  };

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
    const guestSpaces = loadSpacesCache(result.from).spaces;
    clearUserCache(result.from);
    const spaceIds = guestSpaces.length ? importSpaces(guestSpaces) : new Map<string, string>();
    if (guestEntries.length) {
      const n = importTransactions(guestEntries, spaceIds);
      toast.success(`Signed in · added ${n} ${n === 1 ? "entry" : "entries"} from this device`);
    } else {
      toast.success("Signed in");
    }
  }, [auth.userId, auth.isAnonymous, auth.cloud, importTransactions, importSpaces]);

  const range = useMemo(() => getPeriodRange(period, offset), [period, offset]);
  // Only once spaces are loaded, so entries don't flicker into Personal during startup.
  const spacesReady = spacesState.sync === "saved" || spacesState.sync === "local";
  const knownSpaceIds = useMemo(
    () => (spacesReady ? new Set(spaces.map((x) => x.id)) : undefined),
    [spacesReady, spaces]
  );
  const inView = useMemo(
    () => (isAll ? transactions : filterBySpace(transactions, view, knownSpaceIds)),
    [transactions, view, isAll, knownSpaceIds]
  );
  // A trip is looked at as a whole; other views by period.
  const inPeriod = useMemo(() => (isTrip ? inView : filterByRange(inView, range)), [inView, range, isTrip]);
  // "vs last period" — not for trips, which are looked at as a whole.
  const previousRange = useMemo(() => getPeriodRange(period, offset - 1), [period, offset]);
  const inPrevious = useMemo(
    () => (isTrip ? [] : filterByRange(inView, previousRange)),
    [inView, previousRange, isTrip]
  );
  const comparedWith = previousLabel(period, offset, previousRange.label);
  const insightLines = useMemo(
    () => describeComparison(comparePeriods(inPeriod, inPrevious), comparedWith),
    [inPeriod, inPrevious, comparedWith]
  );
  const summaryInput = useMemo(
    () => buildSummaryInput(inPeriod, inPrevious, range, comparedWith),
    [inPeriod, inPrevious, range, comparedWith]
  );
  const spaceBreakdown = useMemo(() => (isAll ? getSpaceBreakdown(inPeriod, spaces) : []), [isAll, inPeriod, spaces]);
  // All-time spending per space for the space list ("" = Personal).
  const spentById = useMemo(() => {
    const totals = new Map<string, number>();
    transactions
      .filter((t) => t.type === "expense")
      .forEach((t) => totals.set(t.spaceId ?? "", (totals.get(t.spaceId ?? "") ?? 0) + t.amount));
    return totals;
  }, [transactions]);
  const editingSpace = spaceSheet && typeof spaceSheet === "object" ? spaceSheet : null;
  // In "All spaces", show which space each entry belongs to.
  const detail = (tx: Transaction): string | null => {
    if (!isAll) return null;
    const s = spaces.find((x) => x.id === tx.spaceId);
    return s ? `${s.emoji} ${s.name}` : null;
  };
  const totals = useMemo(() => getTotals(inPeriod), [inPeriod]);
  const breakdown = useMemo(() => getCategoryBreakdown(inPeriod, breakdownType), [inPeriod, breakdownType]);
  const trend = useMemo(() => getTrend(inPeriod, range.buckets, "expense"), [inPeriod, range]);
  const searching = isFiltering(filters);
  const listed = useMemo(() => {
    // A search looks through all dates of the current space; otherwise show this period.
    const base = searching ? filterTransactions(inView, filters) : inPeriod;
    return categoryFilter ? base.filter((t) => t.category === categoryFilter) : base;
  }, [searching, inView, filters, inPeriod, categoryFilter]);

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

  const handleSaveSpace = (input: SpaceInput) => {
    if (editingSpace) {
      updateSpace(editingSpace.id, input);
      setSpaceSheet(null);
      toast.success("Space updated");
    } else {
      const created = addSpace(input);
      selectView(created.id);
      toast.success(`${created.emoji} ${created.name} created`);
    }
  };

  const handleDeleteSpace = (space: Space) => {
    const n = transactions.filter((t) => t.spaceId === space.id).length;
    const what = n ? ` and its ${n} ${n === 1 ? "entry" : "entries"}` : "";
    if (!window.confirm(`Delete "${space.name}"${what}? This can't be undone.`)) return;
    removeSpaceTransactions(space.id);
    removeSpace(space.id);
    if (view === space.id) selectView(null);
    setSpaceSheet(null);
    toast(`${space.name} deleted`);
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
        sync={syncStatus}
        initial={auth.email && !auth.isAnonymous ? auth.email[0].toUpperCase() : ""}
        avatarUrl={auth.avatarUrl}
        space={isAll ? ALL_VIEW : (activeSpace ?? PERSONAL)}
        onOpenSpaces={() => setSpaceSheet("list")}
        onRetry={retryAll}
        onOpenAccount={() => setSheet("account")}
      />
      {!isTrip && (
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
      )}
      {activeSpace && isTrip ? (
        <TripBudgetCard space={activeSpace} totals={totals} count={inPeriod.length} />
      ) : (
        <>
          <SummaryCard totals={totals} count={inPeriod.length} />
          {isAll && <SpaceBreakdown items={spaceBreakdown} onSelect={selectView} />}
          <TrendChart points={trend} />
        </>
      )}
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
        detail={detail}
        filters={filters}
        onFiltersChange={setFilters}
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
        spaces={spaces}
        defaultSpaceId={isAll ? null : view}
        onSave={handleSave}
        onDelete={handleDelete}
      />
      <SpacesDrawer
        open={spaceSheet === "list"}
        onOpenChange={(o) => !o && setSpaceSheet(null)}
        spaces={spaces}
        active={view}
        spentById={spentById}
        onPick={selectView}
        onEdit={setSpaceSheet}
        onCreate={() => setSpaceSheet("new")}
      />
      <SpaceFormDrawer
        open={spaceSheet === "new" || Boolean(editingSpace)}
        onOpenChange={(o) => !o && setSpaceSheet(null)}
        editing={editingSpace}
        onSave={handleSaveSpace}
        onDelete={handleDeleteSpace}
      />
      <AccountDrawer
        open={sheet === "account"}
        onOpenChange={(o) => !o && closeSheet()}
        auth={auth}
        onSendLink={handleSendLink}
        onGoogle={handleGoogle}
        onSignOut={handleSignOut}
        onOpenInsights={() => setSheet("insights")}
      />
      <InsightsDrawer
        open={sheet === "insights"}
        onOpenChange={(o) => !o && closeSheet()}
        scope={
          isTrip
            ? (activeSpace?.name ?? "")
            : `${(isAll ? ALL_VIEW : (activeSpace ?? PERSONAL)).name} · ${range.label} vs ${comparedWith}`
        }
        available={!isTrip}
        lines={insightLines}
        summaryInput={summaryInput}
        userId={auth.userId}
        aiEnabled={auth.cloud}
        getToken={auth.getToken}
      />
    </div>
  );
}

export function ExpenseApp() {
  const isClient = useIsClient();
  return isClient ? <Dashboard /> : <BootScreen />;
}
