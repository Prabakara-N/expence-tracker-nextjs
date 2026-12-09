"use client";

import { X } from "lucide-react";
import ShinyText from "@/components/ShinyText";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCategory } from "@/lib/categories";
import { formatDayHeading } from "@/lib/date";
import { formatMoney } from "@/lib/format";
import { groupByDate } from "@/lib/stats";
import type { Transaction } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Props {
  transactions: Transaction[];
  filterLabel: string | null;
  onClearFilter: () => void;
  onSelect: (tx: Transaction) => void;
  /** Extra detail per entry, e.g. its space or who paid. */
  detail?: (tx: Transaction) => string | null;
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

export function TransactionList({ transactions, filterLabel, onClearFilter, onSelect, detail }: Props) {
  const groups = groupByDate(transactions);
  return (
    <Card className="gap-2">
      <CardHeader>
        <CardTitle>Transactions</CardTitle>
        {filterLabel && (
          <CardAction>
            <Badge asChild variant="secondary" className="h-7 gap-1 rounded-full px-3">
              <button type="button" onClick={onClearFilter}>
                {filterLabel} <X className="size-3" />
              </button>
            </Badge>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="px-4">
        {groups.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Nothing here yet. Tap + to add one.</p>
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
