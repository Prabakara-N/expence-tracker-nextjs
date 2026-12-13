"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Cell, Label, Pie, PieChart } from "recharts";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCompact, formatMoney } from "@/lib/format";
import type { CategoryTotal } from "@/lib/stats";
import type { TxType } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Whole numbers read faster; tiny slices still show they exist. */
const formatPercent = (p: number): string => (p > 0 && p < 1 ? "<1%" : `${Math.round(p)}%`);

/** Categories shown before "View all"; the list is sorted biggest first. */
const VISIBLE_COUNT = 4;

interface Props {
  type: TxType;
  items: CategoryTotal[];
  selected: string | null;
  onTypeChange: (t: TxType) => void;
  onSelect: (id: string | null) => void;
}

export function CategoryChart({ type, items, selected, onTypeChange, onSelect }: Props) {
  const total = items.reduce((s, c) => s + c.amount, 0);
  const active = items.find((c) => c.id === selected);
  const config = Object.fromEntries(
    items.map((c) => [c.id, { label: c.label, color: c.color }])
  ) satisfies ChartConfig;
  const toggle = (id: string) => onSelect(selected === id ? null : id);
  const [expanded, setExpanded] = useState(false);
  const hidden = items.length - VISIBLE_COUNT;
  // A category picked on the chart stays in the list even when collapsed.
  const shown = expanded
    ? items
    : items.filter((c, i) => i < VISIBLE_COUNT || c.id === selected);

  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle>By category</CardTitle>
        <CardAction>
          <Tabs value={type} onValueChange={(v) => onTypeChange(v as TxType)}>
            <TabsList className="h-8">
              <TabsTrigger value="expense" className="px-3 text-xs">Spent</TabsTrigger>
              <TabsTrigger value="income" className="px-3 text-xs">Income</TabsTrigger>
            </TabsList>
          </Tabs>
        </CardAction>
      </CardHeader>
      <CardContent>
        {total === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No {type === "expense" ? "spending" : "income"} in this period yet.
          </p>
        ) : (
          <>
            <ChartContainer config={config} className="mx-auto aspect-square h-56">
              <PieChart>
                <ChartTooltip
                  content={
                    <ChartTooltipContent
                      hideLabel
                      nameKey="id"
                      formatter={(value, _name, item) => (
                        <div className="flex w-full items-center justify-between gap-3">
                          <span>
                            {item.payload.icon} {item.payload.label}
                          </span>
                          <span className="font-mono font-semibold tabular-nums">
                            {formatMoney(Number(value))}
                            <span className="ml-1.5 text-muted-foreground">{formatPercent(item.payload.percent)}</span>
                          </span>
                        </div>
                      )}
                    />
                  }
                />
                <Pie
                  data={items}
                  dataKey="amount"
                  nameKey="id"
                  innerRadius={66}
                  outerRadius={96}
                  paddingAngle={items.length > 1 ? 2 : 0}
                  cornerRadius={6}
                  strokeWidth={0}
                  onClick={(_, index) => toggle(items[index].id)}
                  className="cursor-pointer"
                >
                  {items.map((c) => (
                    <Cell key={c.id} fill={c.color} fillOpacity={selected && selected !== c.id ? 0.25 : 1} />
                  ))}
                  <Label
                    content={({ viewBox }) => {
                      if (!viewBox || !("cx" in viewBox) || !("cy" in viewBox)) return null;
                      const { cx = 0, cy = 0 } = viewBox;
                      return (
                        <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle">
                          <tspan x={cx} y={cy - 6} className="fill-foreground text-2xl font-bold">
                            {formatCompact(active ? active.amount : total)}
                          </tspan>
                          <tspan x={cx} y={cy + 16} className="fill-muted-foreground text-xs">
                            {active ? `${active.label} · ${formatPercent(active.percent)}` : `${items.length} categories`}
                          </tspan>
                        </text>
                      );
                    }}
                  />
                </Pie>
              </PieChart>
            </ChartContainer>

            <ul className="mt-2 space-y-0.5">
              {shown.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => toggle(c.id)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl px-1.5 py-2 text-left transition-colors active:bg-muted",
                      selected === c.id && "bg-muted",
                      selected && selected !== c.id && "opacity-45"
                    )}
                  >
                    <span
                      className="grid size-10 shrink-0 place-items-center rounded-xl text-lg"
                      style={{ background: `${c.color}22` }}
                    >
                      {c.icon}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="flex justify-between gap-2 text-sm">
                        <span className="truncate font-medium">{c.label}</span>
                        <span className="flex shrink-0 items-baseline gap-2 tabular-nums">
                          <span className="font-semibold">{formatMoney(c.amount)}</span>
                          <span
                            className="w-10 rounded-md px-1 py-0.5 text-center text-xs font-semibold"
                            style={{ background: `${c.color}22`, color: c.color }}
                          >
                            {formatPercent(c.percent)}
                          </span>
                        </span>
                      </span>
                      <span className="h-1.5 overflow-hidden rounded-full bg-muted">
                        <span
                          className="block h-full rounded-full transition-[width] duration-500"
                          style={{ width: `${c.percent}%`, background: c.color }}
                        />
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {c.count} {c.count === 1 ? "entry" : "entries"}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {hidden > 0 && (
              <button
                type="button"
                onClick={() => setExpanded(!expanded)}
                aria-expanded={expanded}
                className="mt-1 flex w-full items-center justify-center gap-1 rounded-xl py-2 text-sm font-medium text-primary transition-colors active:bg-muted"
              >
                {expanded ? "Show less" : `View all (${items.length})`}
                <ChevronDown className={cn("size-4 transition-transform", expanded && "rotate-180")} />
              </button>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
