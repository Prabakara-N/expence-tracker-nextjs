"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney } from "@/lib/format";
import type { SpaceTotal } from "@/lib/spaces";
import { cn } from "@/lib/utils";

interface Props {
  items: SpaceTotal[];
  onSelect: (id: string | null) => void;
}

/** "All spaces" view: how this period's spending splits across spaces. Collapsed by default. */
export function SpaceBreakdown({ items, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const total = items.reduce((s, x) => s + x.spent, 0);

  return (
    <Card className={cn(open ? "gap-3" : "gap-0")}>
      <CardHeader>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls={panelId}
          className="flex min-h-6 w-full items-center gap-2 text-left"
        >
          <CardTitle className="leading-none">By space</CardTitle>
          {!open && items.length > 0 && (
            <span className="text-xs leading-none pt-1 text-muted-foreground tabular-nums">
              {items.length} {items.length === 1 ? "space" : "spaces"} · {formatMoney(total)}
            </span>
          )}
          <ChevronDown
            className={cn("ml-auto size-4 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")}
          />
        </button>
      </CardHeader>
      <CardContent id={panelId} hidden={!open} className="px-4">
        {items.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">No spending in this period.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {items.map((s) => (
              <li key={s.id ?? "personal"}>
                <button
                  type="button"
                  onClick={() => onSelect(s.id)}
                  className="flex w-full flex-col gap-1.5 rounded-xl px-1.5 py-2 text-left transition-colors active:bg-muted"
                >
                  <span className="flex w-full items-center gap-2">
                    <span aria-hidden>{s.emoji}</span>
                    <span className="truncate font-medium">{s.name}</span>
                    <span className="text-xs text-muted-foreground">{Math.round(s.percent)}%</span>
                    <span className="ml-auto font-semibold tabular-nums">{formatMoney(s.spent)}</span>
                  </span>
                  <span className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <span className="block h-full rounded-full bg-primary" style={{ width: `${s.percent}%` }} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
