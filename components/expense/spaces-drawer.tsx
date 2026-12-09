"use client";

import { Check, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { formatMoney } from "@/lib/format";
import { ALL_SPACES, kindInfo, PERSONAL } from "@/lib/spaces";
import type { Space } from "@/lib/types";
import { cn } from "@/lib/utils";

/** null = Personal, ALL_SPACES = overview, otherwise a space id. */
export type SpaceView = string | null;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaces: Space[];
  active: SpaceView;
  /** All-time spending per view id ("" = Personal). */
  spentById: ReadonlyMap<string, number>;
  onPick: (view: SpaceView) => void;
  onEdit: (space: Space) => void;
  onCreate: () => void;
}

interface RowProps {
  emoji: string;
  name: string;
  hint: string;
  selected: boolean;
  onPick: () => void;
  onEdit?: () => void;
}

function Row({ emoji, name, hint, selected, onPick, onEdit }: RowProps) {
  return (
    <li className="flex items-center gap-1">
      <button
        type="button"
        onClick={onPick}
        aria-current={selected || undefined}
        className={cn(
          "flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-2.5 text-left transition-colors active:bg-muted",
          selected && "bg-muted"
        )}
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-lg" aria-hidden>
          {emoji}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[15px] font-medium">{name}</span>
          <span className="truncate text-xs text-muted-foreground">{hint}</span>
        </span>
        {selected && <Check className="size-4 shrink-0 text-primary" />}
      </button>
      {onEdit && (
        <Button variant="ghost" size="icon-lg" onClick={onEdit} aria-label={`Edit ${name}`}>
          <Pencil />
        </Button>
      )}
    </li>
  );
}

export function SpacesDrawer({ open, onOpenChange, spaces, active, spentById, onPick, onEdit, onCreate }: Props) {
  const spent = (id: string) => `${formatMoney(spentById.get(id) ?? 0)} spent`;
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-h-[90dvh] max-w-xl">
        <DrawerHeader className="pb-1">
          <DrawerTitle>Spaces</DrawerTitle>
          <DrawerDescription>Keep trips, family and friends separate from your day-to-day.</DrawerDescription>
        </DrawerHeader>
        <ul className="flex flex-col gap-0.5 overflow-y-auto px-3">
          <Row
            emoji="📊"
            name="All spaces"
            hint="Overview of everything"
            selected={active === ALL_SPACES}
            onPick={() => onPick(ALL_SPACES)}
          />
          <Row
            emoji={PERSONAL.emoji}
            name={PERSONAL.name}
            hint={`Day-to-day · ${spent("")}`}
            selected={active === null}
            onPick={() => onPick(null)}
          />
          {spaces.map((s) => (
            <Row
              key={s.id}
              emoji={s.emoji}
              name={s.name}
              hint={`${kindInfo(s.kind).label} · ${spent(s.id)}`}
              selected={active === s.id}
              onPick={() => onPick(s.id)}
              onEdit={() => onEdit(s)}
            />
          ))}
        </ul>
        <DrawerFooter>
          <Button size="lg" className="h-12 text-base" onClick={onCreate}>
            <Plus /> New space
          </Button>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
