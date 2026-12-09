"use client";

import { BackgroundGradient } from "@/components/ui/background-gradient";
import { formatMoney } from "@/lib/format";
import type { Space } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Props {
  space: Space;
  totals: { income: number; expense: number; balance: number };
  count: number;
}

function Stat({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div>
      <p className="text-[11px] text-white/55">{label}</p>
      <p className={cn("text-[15px] font-semibold tabular-nums", className)}>{value}</p>
    </div>
  );
}

/** A trip as a whole: spent vs budget, money in, and what's left. */
export function TripBudgetCard({ space, totals, count }: Props) {
  const { budget } = space;
  const spent = totals.expense;
  const used = budget ? Math.min(100, (spent / budget) * 100) : 0;
  const over = budget !== null && spent > budget;
  return (
    <BackgroundGradient containerClassName="rounded-[26px]" className="rounded-3xl bg-zinc-950 p-5 text-white">
      <p className="text-xs font-medium text-white/60">Trip spent</p>
      <p className="mt-0.5 text-[2.1rem] leading-tight font-bold tracking-tight tabular-nums">{formatMoney(spent)}</p>
      {budget !== null && (
        <div className="mt-3">
          <div
            className="h-2 overflow-hidden rounded-full bg-white/10"
            role="progressbar"
            aria-label="Budget used"
            aria-valuenow={Math.round(used)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className={cn("h-full rounded-full", over ? "bg-rose-400" : "bg-emerald-400")} style={{ width: `${used}%` }} />
          </div>
          <p className={cn("mt-1.5 text-xs", over ? "text-rose-300" : "text-white/60")}>
            {over
              ? `${formatMoney(spent - budget)} over the ${formatMoney(budget)} budget`
              : `${formatMoney(budget - spent)} left of ${formatMoney(budget)} budget`}
          </p>
        </div>
      )}
      <div className="mt-4 grid grid-cols-[1fr_1fr_auto] gap-3 border-t border-white/10 pt-3.5">
        <Stat label="Income" value={formatMoney(totals.income)} className="text-emerald-300" />
        <Stat label="Balance" value={formatMoney(totals.balance)} className={cn(totals.balance < 0 && "text-rose-300")} />
        <div className="text-right">
          <Stat label="Entries" value={String(count)} />
        </div>
      </div>
    </BackgroundGradient>
  );
}
