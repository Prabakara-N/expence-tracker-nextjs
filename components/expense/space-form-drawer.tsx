"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { kindInfo, MAX_SPACE_NAME, SPACE_KINDS, validateSpaceInput } from "@/lib/spaces";
import type { Space, SpaceInput, SpaceKind } from "@/lib/types";
import { cn } from "@/lib/utils";

const EMOJIS = ["✈️", "🏖️", "🏔️", "🚗", "🏕️", "📍", "🏙️", "🏡", "👨‍👩‍👧", "🏠", "🍻", "🎉", "🎁", "🏋️", "💪", "🧘", "🎓", "💼", "🛒", "📁"];

interface FormState {
  name: string;
  kind: SpaceKind;
  emoji: string;
  budget: string;
}

const blank = (): FormState => ({ name: "", kind: "trip", emoji: "", budget: "" });

const fromSpace = (s: Space): FormState => ({
  name: s.name,
  kind: s.kind,
  emoji: s.emoji,
  budget: s.budget ? String(s.budget) : "",
});

interface FormProps {
  editing: Space | null;
  onSave: (input: SpaceInput) => void;
  onDelete: (space: Space) => void;
}

function SpaceForm({ editing, onSave, onDelete }: FormProps) {
  const [form, setForm] = useState<FormState>(() => (editing ? fromSpace(editing) : blank()));
  const [error, setError] = useState("");
  const isTrip = form.kind === "trip";
  const emoji = form.emoji || kindInfo(form.kind).emoji;

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const input: SpaceInput = { ...form, emoji };
    const message = validateSpaceInput(input);
    if (message) {
      setError(message);
      return;
    }
    onSave(input);
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 overflow-y-auto px-4 pb-2">
      <div className="grid gap-1.5">
        <Label>Type</Label>
        <div className="grid grid-cols-4 gap-2">
          {SPACE_KINDS.map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => setForm((f) => ({ ...f, kind: k.id, emoji: "" }))}
              aria-pressed={form.kind === k.id}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-xl border py-2 text-xs font-medium transition-colors",
                form.kind === k.id ? "border-primary bg-primary/10 text-primary" : "bg-card"
              )}
            >
              <span className="text-xl" aria-hidden>{k.emoji}</span>
              {k.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">{kindInfo(form.kind).hint}</p>
      </div>

      <div className="grid gap-1.5">
        <div className="flex items-baseline justify-between">
          <Label htmlFor="space-name">Name</Label>
          <span className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
            {form.name.length}/{MAX_SPACE_NAME}
          </span>
        </div>
        <div className="flex gap-2">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl border bg-muted text-2xl" aria-hidden>
            {emoji}
          </span>
          <Input
            id="space-name"
            className="h-12 text-base"
            placeholder={isTrip ? "e.g. Goa Trip 2026" : form.kind === "family" ? "e.g. Family" : form.kind === "friends" ? "e.g. Friends" : "e.g. Chennai"}
            maxLength={MAX_SPACE_NAME}
            autoComplete="off"
            autoFocus={!editing}
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
          />
        </div>
        <div className="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4" aria-label="Icon">
          {EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => set("emoji", e)}
              aria-label={`Icon ${e}`}
              aria-pressed={emoji === e}
              className={cn(
                "grid size-9 shrink-0 place-items-center rounded-lg border text-lg",
                emoji === e ? "border-primary bg-primary/10" : "bg-card"
              )}
            >
              {e}
            </button>
          ))}
        </div>
      </div>

      {isTrip && (
        <div className="grid gap-1.5">
          <Label htmlFor="space-budget">Trip budget (optional)</Label>
          <Input
            id="space-budget"
            type="number"
            inputMode="decimal"
            min="0"
            step="1"
            className="h-12 text-base"
            placeholder="e.g. 40000"
            value={form.budget}
            onChange={(e) => set("budget", e.target.value)}
          />
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}

      <DrawerFooter className="px-0">
        <Button type="submit" size="lg" className="h-12 text-base">
          {editing ? "Save changes" : "Create space"}
        </Button>
        {editing && (
          <Button type="button" variant="ghost" className="h-11 text-destructive" onClick={() => onDelete(editing)}>
            <Trash2 /> Delete space
          </Button>
        )}
      </DrawerFooter>
    </form>
  );
}

interface Props extends FormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SpaceFormDrawer({ open, onOpenChange, editing, onSave, onDelete }: Props) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange} repositionInputs={false}>
      <DrawerContent className="mx-auto max-h-[94dvh] max-w-xl">
        <DrawerHeader className="pb-2">
          <DrawerTitle>{editing ? "Edit space" : "New space"}</DrawerTitle>
          <DrawerDescription className="sr-only">Create or edit a space</DrawerDescription>
        </DrawerHeader>
        {open && (
          <SpaceForm
            key={editing?.id ?? "new"}
            editing={editing}
            onSave={onSave}
            onDelete={onDelete}
          />
        )}
      </DrawerContent>
    </Drawer>
  );
}
