"use client";

import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, XAxis } from "recharts";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { formatMoney } from "@/lib/format";
import type { TrendPoint } from "@/lib/stats";

const config = { amount: { label: "Spent", color: "var(--primary)" } } satisfies ChartConfig;

export function TrendChart({ points }: { points: TrendPoint[] }) {
  const total = points.reduce((s, p) => s + p.amount, 0);
  const avg = Math.round(total / Math.max(1, points.length));

  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle>Spending trend</CardTitle>
        <CardDescription>
          Avg {formatMoney(avg)} · <span className="text-expense">red</span> = above average
        </CardDescription>
        <CardAction className="text-base font-semibold tabular-nums">{formatMoney(total)}</CardAction>
      </CardHeader>
      <CardContent className="px-2">
        <ChartContainer config={config} className="aspect-auto h-48 w-full">
          <BarChart data={points} margin={{ top: 8, left: 4, right: 4 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              interval={0}
              fontSize={11}
            />
            <ChartTooltip
              cursor={{ fill: "var(--muted)", radius: 8 }}
              content={
                <ChartTooltipContent
                  hideIndicator
                  formatter={(value) => (
                    <span className="font-mono font-semibold tabular-nums">{formatMoney(Number(value))}</span>
                  )}
                />
              }
            />
            {total > 0 && (
              <ReferenceLine y={avg} stroke="var(--muted-foreground)" strokeDasharray="4 4" strokeOpacity={0.6} />
            )}
            <Bar dataKey="amount" radius={[6, 6, 2, 2]} maxBarSize={28}>
              {points.map((p) => (
                <Cell
                  key={p.key}
                  fill={p.amount > avg && total > 0 ? "var(--expense)" : "var(--color-amount)"}
                  fillOpacity={p.amount > avg ? 1 : 0.75}
                />
              ))}
            </Bar>
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
