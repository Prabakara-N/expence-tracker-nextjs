"use client";

import { Search, X } from "lucide-react";
import { useState } from "react";
import ShinyText from "@/components/ShinyText";
import { TransactionFilters } from "@/components/expense/transaction-filters";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCategory } from "@/lib/categories";
import { formatDayHeading } from "@/lib/date";
import { formatMoney } from "@/lib/format";
import { EMPTY_FILTERS, type Filters, isFiltering } from "@/lib/search";
import { getTotals, groupByDate } from "@/lib/stats";
import type { Transaction } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Props {
  transactions: Transaction[];
  filterLabel: string | null;
  onClearFilter: () => void;
  onSelect: (tx: Transaction) => void;
  /** Extra detail per entry, e.g. its space. */
  detail?: (tx: Transaction) => string | null;
  filters: Filters;
  onFiltersChange: (filters: Filters) => void;
}

interface RowProps {
  tx: Transaction;
  onSelect: (tx: Transaction) => void;
  detail?: (tx: Transaction) => string | null;
}

function Row({ tx, onSelect, detail }: RowProps) {
  const extra = detail?.(tx);
  const cat = getCategory(tx.category);
  const pending = tx.categoryStatus === "pending";
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(tx)}
        className="flex w-full items-center gap-3 rounded-xl px-1.5 py-2.5 text-left transition-colors active:bg-muted"
      >
        <span
          className="grid size-10 shrink-0 place-items-center rounded-xl text-lg"
          style={{ background: `${cat.color}22` }}
        >
          {cat.icon}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[15px] font-medium">{tx.title}</span>
          <span className="text-xs text-muted-foreground">
            {pending ? (
              <span className="inline-flex items-center gap-1">
                <ShinyText text={`${cat.label} · AI sorting…`} speed={1.6} color="#8b8fa3" shineColor="#a5b4fc" />
              </span>
            ) : (
              <>
                {cat.label}
                {tx.categorySource === "ai" && <span className="ml-1 text-primary/70">✨</span>}
                {extra && <span> · {extra}</span>}
              </>
            )}
          </span>
        </span>
        <span className={cn("shrink-0 text-[15px] font-semibold tabular-nums", tx.type === "expense" ? "text-expense" : "text-income")}>
          {tx.type === "expense" ? "−" : "+"}
          {formatMoney(tx.amount)}
        </span>
      </button>
    </li>
  );
}

export function TransactionList({
  transactions,
  filterLabel,
  onClearFilter,
  onSelect,
  detail,
  filters,
  onFiltersChange,
}: Props) {
  const [searchOpen, setSearchOpen] = useState(false);
  const groups = groupByDate(transactions);
  const searching = isFiltering(filters);
  const totals = searching ? getTotals(transactions) : null;

  const toggleSearch = () => {
    if (searchOpen) onFiltersChange(EMPTY_FILTERS);
    setSearchOpen(!searchOpen);
  };

  return (
    <Card className="gap-2">
      <CardHeader>
        <CardTitle>{searching ? "Results" : "Transactions"}</CardTitle>
        {totals && (
          <CardDescription className="tabular-nums">
            {transactions.length} {transactions.length === 1 ? "entry" : "entries"}
            {totals.expense > 0 && ` · ${formatMoney(totals.expense)} spent`}
            {totals.income > 0 && ` · ${formatMoney(totals.income)} income`}
          </CardDescription>
        )}
        <CardAction className="flex items-center gap-1.5">
          {filterLabel && (
            <Badge asChild variant="secondary" className="h-7 gap-1 rounded-full px-3">
              <button type="button" onClick={onClearFilter}>
                {filterLabel} <X className="size-3" />
              </button>
            </Badge>
          )}
          <Button
            variant={searchOpen ? "secondary" : "ghost"}
            size="icon"
            className="size-8 rounded-full"
            onClick={toggleSearch}
            aria-label={searchOpen ? "Close search" : "Search entries"}
            aria-expanded={searchOpen}
          >
            {searchOpen ? <X /> : <Search />}
          </Button>
        </CardAction>
      </CardHeader>
      {searchOpen && <TransactionFilters filters={filters} onChange={onFiltersChange} />}
      <CardContent className="px-4">
        {groups.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {searching ? "No entries match your search." : "Nothing here yet. Tap + to add one."}
          </p>
        ) : (
          <div className="-mr-2 max-h-[60vh] overflow-y-auto overscroll-contain pr-2 [scrollbar-width:thin]">
            {groups.map((g) => {
              const spent = g.items.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
              return (
                <div key={g.date} className="mt-2 first:mt-0">
                  <div className="sticky top-0 z-10 flex justify-between bg-card px-1.5 py-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                    <span>{formatDayHeading(g.date)}</span>
                    {spent > 0 && <span className="tabular-nums">{formatMoney(spent)}</span>}
                  </div>
                  <ul>
                    {g.items.map((tx) => (
                      <Row key={tx.id} tx={tx} onSelect={onSelect} detail={detail} />
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
