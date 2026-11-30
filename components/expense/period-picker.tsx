"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PERIODS } from "@/lib/constants";
import type { PeriodId } from "@/lib/types";

interface Props {
  period: PeriodId;
  offset: number;
  label: string;
  onPeriodChange: (p: PeriodId) => void;
  onOffsetChange: (o: number) => void;
}

export function PeriodPicker({ period, offset, label, onPeriodChange, onOffsetChange }: Props) {
  return (
    <div className="space-y-1.5">
      <Tabs value={period} onValueChange={(v) => onPeriodChange(v as PeriodId)}>
        <TabsList className="grid h-10 w-full grid-cols-5">
          {PERIODS.map((p) => (
            <TabsTrigger key={p.id} value={p.id} className="text-[13px]">
              {p.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="icon-lg" onClick={() => onOffsetChange(offset - 1)} aria-label="Previous period">
          <ChevronLeft />
        </Button>
        <button type="button" className="flex flex-col items-center" onClick={() => onOffsetChange(0)}>
          <span className="text-sm font-semibold">{label}</span>
          {offset !== 0 && <span className="text-[11px] font-medium text-primary">Back to now</span>}
        </button>
        <Button
          variant="ghost"
          size="icon-lg"
          onClick={() => onOffsetChange(offset + 1)}
          disabled={offset >= 0}
          aria-label="Next period"
        >
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}
