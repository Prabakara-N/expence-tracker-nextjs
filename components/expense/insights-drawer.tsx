"use client";

import { Loader2, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { summarizeRemote } from "@/lib/ai-client";
import { loadCachedSummary, saveCachedSummary, type SummaryInput, summaryKey } from "@/lib/ai-summary";

interface PanelProps {
  /** Plain comparison sentences (see lib/insights). */
  lines: string[];
  summaryInput: SummaryInput;
  userId: string;
  /** AI needs the cloud backend; hide the button in device-only mode. */
  aiEnabled: boolean;
  getToken: () => Promise<string | null>;
}

/** "vs last month" sentences, plus an on-demand AI summary that is cached per data. */
function InsightsPanel({ lines, summaryInput, userId, aiEnabled, getToken }: PanelProps) {
  const key = useMemo(() => summaryKey(summaryInput), [summaryInput]);
  const cached = useMemo(() => loadCachedSummary(userId, key), [userId, key]);
  const [fetched, setFetched] = useState<{ key: string; lines: string[] } | null>(null);
  // The data being summarized right now (switching period mid-request frees the button).
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const busy = busyKey === key;
  const [error, setError] = useState<{ key: string; message: string } | null>(null);

  const aiLines = fetched?.key === key ? fetched.lines : cached;
  const errorMessage = error?.key === key ? error.message : "";
  const hasSpending = summaryInput.spent > 0 || summaryInput.previousSpent > 0;

  const summarize = async () => {
    setBusyKey(key);
    setError(null);
    try {
      const result = await summarizeRemote(summaryInput, await getToken());
      saveCachedSummary(userId, key, result);
      setFetched({ key, lines: result });
    } catch (err) {
      setError({ key, message: err instanceof Error ? err.message : "Couldn't get a summary" });
    } finally {
      setBusyKey((k) => (k === key ? null : k));
    }
  };

  if (!lines.length && !hasSpending) {
    return <p className="py-6 text-center text-sm text-muted-foreground">No spending to compare yet.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      {lines.length > 0 && (
        <ul className="flex flex-col gap-1.5 text-sm">
          {lines.map((line, i) => (
            <li key={i} className={i === 0 ? "font-medium" : "text-muted-foreground"}>
              {line}
            </li>
          ))}
        </ul>
      )}
      {aiLines ? (
        <div className="rounded-xl bg-primary/8 p-3">
          <p className="mb-1 flex items-center gap-1 text-[11px] font-semibold tracking-wide text-primary uppercase">
            <Sparkles className="size-3" /> AI summary
          </p>
          <ul className="flex flex-col gap-1 text-sm">
            {aiLines.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </div>
      ) : (
        aiEnabled &&
        hasSpending && (
          <Button variant="outline" size="lg" className="h-11" onClick={summarize} disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Sparkles />} Summarize with AI
          </Button>
        )
      )}
      {errorMessage && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      )}
    </div>
  );
}

interface Props extends PanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** e.g. "Personal · Dec 2026 vs last month". */
  scope: string;
  /** Trips are looked at as a whole, so there is no previous period to compare with. */
  available: boolean;
}

/** Opened from the account menu; nothing stays on screen once it's closed. */
export function InsightsDrawer({ open, onOpenChange, scope, available, ...panel }: Props) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-h-[90dvh] max-w-xl">
        <DrawerHeader className="pb-2">
          <DrawerTitle>Insights</DrawerTitle>
          <DrawerDescription>{scope}</DrawerDescription>
        </DrawerHeader>
        <div className="overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
          {!open ? null : available ? (
            <InsightsPanel {...panel} />
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Insights compare one period with the one before. Switch to Personal, All spaces or another space to see them.
            </p>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
