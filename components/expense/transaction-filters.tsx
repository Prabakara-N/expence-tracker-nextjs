"use client";

import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { todayISO } from "@/lib/date";
import { EMPTY_FILTERS, type Filters, isFiltering } from "@/lib/search";

interface Props {
  filters: Filters;
  onChange: (filters: Filters) => void;
}

/** Search box + type, amount and date filters. Searches all dates of the current space. */
export function TransactionFilters({ filters, onChange }: Props) {
  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => onChange({ ...filters, [key]: value });

  return (
    <div className="flex flex-col gap-2.5 px-4 pb-1">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          className="h-11 pr-9 pl-9 text-base"
          placeholder="Search e.g. Swiggy, fuel, rent"
          aria-label="Search entries"
          autoFocus
          enterKeyHint="search"
          value={filters.query}
          onChange={(e) => set("query", e.target.value)}
        />
        {isFiltering(filters) && (
          <button
            type="button"
            onClick={() => onChange(EMPTY_FILTERS)}
            className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-muted-foreground active:bg-muted"
            aria-label="Clear search and filters"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      <Tabs value={filters.type} onValueChange={(v) => set("type", v as Filters["type"])}>
        <TabsList className="grid h-9 w-full grid-cols-3">
          <TabsTrigger value="all" className="text-xs">All</TabsTrigger>
          <TabsTrigger value="expense" className="text-xs">Spent</TabsTrigger>
          <TabsTrigger value="income" className="text-xs">Income</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="grid grid-cols-2 gap-2">
        <Input
          type="number"
          inputMode="decimal"
          min="0"
          className="h-10"
          placeholder="Min ₹"
          aria-label="Minimum amount"
          value={filters.min}
          onChange={(e) => set("min", e.target.value)}
        />
        <Input
          type="number"
          inputMode="decimal"
          min="0"
          className="h-10"
          placeholder="Max ₹"
          aria-label="Maximum amount"
          value={filters.max}
          onChange={(e) => set("max", e.target.value)}
        />
        <label className="grid gap-0.5 text-[11px] text-muted-foreground">
          From
          <Input
            type="date"
            className="h-10 text-sm text-foreground"
            max={filters.to || todayISO()}
            value={filters.from}
            onChange={(e) => set("from", e.target.value)}
          />
        </label>
        <label className="grid gap-0.5 text-[11px] text-muted-foreground">
          To
          <Input
            type="date"
            className="h-10 text-sm text-foreground"
            min={filters.from || undefined}
            max={todayISO()}
            value={filters.to}
            onChange={(e) => set("to", e.target.value)}
          />
        </label>
      </div>
      <p className="text-[11px] text-muted-foreground">Searching all dates in this space.</p>
    </div>
  );
}
