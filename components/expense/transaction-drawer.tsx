"use client";

import { Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { categoriesFor, getCategory } from "@/lib/categories";
import { todayISO } from "@/lib/date";
import { matchSuggestions, type TitleSuggestion } from "@/lib/suggestions";
import { PERSONAL } from "@/lib/spaces";
import { validateInput } from "@/lib/transactions";
import type { Space, Transaction, TransactionInput, TxType } from "@/lib/types";
import { cn } from "@/lib/utils";

interface FormState {
  type: TxType;
  amount: string;
  title: string;
  date: string;
  category: string;
  spaceId: string | null;
}

const blank = (spaceId: string | null): FormState => ({
  type: "expense",
  amount: "",
  title: "",
  date: todayISO(),
  category: "",
  spaceId,
});

const fromTx = (tx: Transaction): FormState => ({
  spaceId: tx.spaceId,
  type: tx.type,
  amount: String(tx.amount),
  title: tx.title,
  date: tx.date,
  // Only pre-select when the user chose it; otherwise stay on "Auto".
  category: tx.categorySource === "manual" ? tx.category : "",
});

interface FormProps {
  editing: Transaction | null;
  /** Titles the user has entered at least twice (see lib/suggestions). */
  suggestions: TitleSuggestion[];
  /** All spaces, for the space picker (hidden when there are none). */
  spaces: Space[];
  /** Where a new entry goes: the space being viewed (null = Personal). */
  defaultSpaceId: string | null;
  onSave: (input: TransactionInput) => void;
  onDelete: (tx: Transaction) => void;
}

interface ChipProps {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

const Chip = ({ selected, onClick, children }: ChipProps) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={selected}
    className={cn(
      "h-9 shrink-0 rounded-full border px-3.5 text-sm whitespace-nowrap transition-colors",
      selected ? "border-primary bg-primary text-primary-foreground" : "bg-card text-foreground"
    )}
  >
    {children}
  </button>
);

function TransactionForm({ editing, suggestions, spaces, defaultSpaceId, onSave, onDelete }: FormProps) {
  const [form, setForm] = useState<FormState>(() => {
    const initial = editing ? fromTx(editing) : blank(defaultSpaceId);
    // An entry whose space was deleted elsewhere is saved back into Personal.
    return initial.spaceId && !spaces.some((x) => x.id === initial.spaceId)
      ? { ...initial, spaceId: null }
      : initial;
  });
  const [error, setError] = useState("");

  // Only for new entries: when editing, the title is already decided.
  const matches = useMemo(
    () => (editing ? [] : matchSuggestions(suggestions, form.title, form.type)),
    [editing, suggestions, form.title, form.type]
  );

  // Reuse last time's category too, so a repeat entry needs no AI call.
  const pick = (s: TitleSuggestion) => setForm((f) => ({ ...f, title: s.title, category: s.category || f.category }));

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({
      ...f,
      [key]: value,
      ...(key === "type" ? { category: "" } : {}),
    }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const message = validateInput(form);
    if (message) {
      setError(message);
      return;
    }
    onSave({ ...form, amount: Number(form.amount) });
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 overflow-y-auto px-4 pb-2">
      <ToggleGroup
        type="single"
        value={form.type}
        onValueChange={(v) => v && set("type", v as TxType)}
        className="grid w-full grid-cols-2 rounded-xl bg-muted p-1"
      >
        <ToggleGroupItem
          value="expense"
          className="h-10 rounded-lg font-semibold data-[state=on]:bg-expense data-[state=on]:text-white"
        >
          Expense
        </ToggleGroupItem>
        <ToggleGroupItem
          value="income"
          className="h-10 rounded-lg font-semibold data-[state=on]:bg-income data-[state=on]:text-white"
        >
          Income
        </ToggleGroupItem>
      </ToggleGroup>

      <label className="flex items-center justify-center gap-1 py-1">
        <span className="text-3xl font-bold text-muted-foreground">₹</span>
        <input
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          placeholder="0"
          aria-label="Amount"
          autoFocus={!editing}
          value={form.amount}
          onChange={(e) => set("amount", e.target.value)}
          style={{ width: `${Math.max(1, form.amount.length) + 0.6}ch` }}
          className="max-w-64 min-w-[1.6ch] bg-transparent text-5xl font-bold tabular-nums outline-none placeholder:text-muted-foreground/40"
        />
      </label>

      <div className="grid gap-1.5">
        <Label htmlFor="tx-title">What for?</Label>
        <Input
          id="tx-title"
          className="h-12 text-base"
          placeholder={form.type === "expense" ? "e.g. Swiggy dinner" : "e.g. Salary"}
          maxLength={80}
          autoComplete="off"
          enterKeyHint="done"
          value={form.title}
          onChange={(e) => set("title", e.target.value)}
        />
        {matches.length > 0 && (
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pt-0.5" aria-label="Suggestions">
            {matches.map((s) => (
              <button
                key={s.title}
                type="button"
                onClick={() => pick(s)}
                className="h-8 shrink-0 rounded-full border border-dashed bg-card px-3 text-sm whitespace-nowrap text-foreground transition-colors active:bg-muted"
              >
                {s.category && <span className="mr-1">{getCategory(s.category).icon}</span>}
                {s.title}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="tx-date">Date</Label>
        <Input
          id="tx-date"
          type="date"
          className="h-12 text-base"
          max={todayISO()}
          value={form.date}
          onChange={(e) => set("date", e.target.value)}
        />
      </div>

      <div className="grid gap-1.5">
        <Label>Category</Label>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {[{ id: "", label: "Auto", icon: "✨" }, ...categoriesFor(form.type)].map((c) => (
            <button
              key={c.id || "auto"}
              type="button"
              onClick={() => set("category", c.id)}
              className={cn(
                "h-9 shrink-0 rounded-full border px-3.5 text-sm whitespace-nowrap transition-colors",
                form.category === c.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-card text-foreground"
              )}
            >
              {c.icon} {c.label}
            </button>
          ))}
        </div>
      </div>

      {spaces.length > 0 && (
        <div className="grid gap-1.5">
          <Label>Space</Label>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
            <Chip selected={form.spaceId === null} onClick={() => set("spaceId", null)}>
              {PERSONAL.emoji} {PERSONAL.name}
            </Chip>
            {spaces.map((x) => (
              <Chip key={x.id} selected={form.spaceId === x.id} onClick={() => set("spaceId", x.id)}>
                {x.emoji} {x.name}
              </Chip>
            ))}
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}

      <DrawerFooter className="px-0">
        <Button
          type="submit"
          size="lg"
          className={cn("h-12 text-base", form.type === "expense" ? "bg-expense" : "bg-income", "text-white hover:opacity-90")}
        >
          {editing ? "Save changes" : `Add ${form.type}`}
        </Button>
        {editing && (
          <Button type="button" variant="ghost" className="h-11 text-destructive" onClick={() => onDelete(editing)}>
            <Trash2 /> Delete entry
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

export function TransactionDrawer({
  open,
  onOpenChange,
  editing,
  suggestions,
  spaces,
  defaultSpaceId,
  onSave,
  onDelete,
}: Props) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange} repositionInputs={false}>
      <DrawerContent className="mx-auto max-h-[94dvh] max-w-xl">
        <DrawerHeader className="pb-2">
          <DrawerTitle>{editing ? "Edit entry" : "New entry"}</DrawerTitle>
          <DrawerDescription className="sr-only">Add or edit an income or expense</DrawerDescription>
        </DrawerHeader>
        {/* Remount per open so the form resets cleanly. */}
        {open && (
          <TransactionForm
            key={editing?.id ?? "new"}
            editing={editing}
            suggestions={suggestions}
            spaces={spaces}
            defaultSpaceId={defaultSpaceId}
            onSave={onSave}
            onDelete={onDelete}
          />
        )}
      </DrawerContent>
    </Drawer>
  );
}
