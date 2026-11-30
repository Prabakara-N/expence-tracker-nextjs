"use client";

import CountUp from "@/components/CountUp";
import { BackgroundGradient } from "@/components/ui/background-gradient";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Props {
  totals: { income: number; expense: number; balance: number };
  count: number;
}

const Money = ({ value, className }: { value: number; className?: string }) => (
  <CountUp
    to={Math.round(Math.abs(value))}
    prefix={value < 0 ? "-₹" : "₹"}
    separator=","
    duration={0.8}
    trigger="load"
    className={cn("tabular-nums", className)}
  />
);

export function SummaryCard({ totals, count }: Props) {
  return (
    <BackgroundGradient containerClassName="rounded-[26px]" className="rounded-3xl bg-zinc-950 p-5 text-white">
      <p className="text-xs font-medium text-white/60">Spent</p>
      <p className="mt-0.5 text-[2.1rem] leading-tight font-bold tracking-tight" aria-label={formatMoney(totals.expense)}>
        <Money value={totals.expense} />
      </p>
      <div className="mt-4 grid grid-cols-[1fr_1fr_auto] gap-3 border-t border-white/10 pt-3.5">
        <div>
          <p className="text-[11px] text-white/55">Income</p>
          <p className="text-[15px] font-semibold text-emerald-300">
            <Money value={totals.income} />
          </p>
        </div>
        <div>
          <p className="text-[11px] text-white/55">Balance</p>
          <p className={cn("text-[15px] font-semibold", totals.balance < 0 && "text-rose-300")}>
            <Money value={totals.balance} />
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] text-white/55">Entries</p>
          <p className="text-[15px] font-semibold tabular-nums">{count}</p>
        </div>
      </div>
    </BackgroundGradient>
  );
}
