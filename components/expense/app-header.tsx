"use client";

import { CloudOff, RefreshCw, User } from "lucide-react";
import Image from "next/image";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { SyncStatus } from "@/lib/types";

const SYNC: Record<SyncStatus, { label: string; dot: string }> = {
  local: { label: "On device", dot: "bg-muted-foreground" },
  loading: { label: "Loading", dot: "bg-amber-500 animate-pulse" },
  saving: { label: "Saving", dot: "bg-amber-500 animate-pulse" },
  saved: { label: "Synced", dot: "bg-income" },
  offline: { label: "Offline", dot: "bg-muted-foreground" },
  error: { label: "Retry", dot: "bg-destructive" },
};

interface Props {
  sync: SyncStatus;
  initial: string;
  /** Google profile photo; the initial (or a person icon) shows when empty or it fails to load. */
  avatarUrl: string;
  onRetry: () => void;
  onOpenAccount: () => void;
}

export function AppHeader({ sync, initial, avatarUrl, onRetry, onOpenAccount }: Props) {
  const s = SYNC[sync];
  const needsRetry = sync === "error" || sync === "offline";
  return (
    <header className="sticky top-0 z-20 -mx-4 mb-1 flex items-center justify-between bg-background/80 px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-3 backdrop-blur-xl">
      <div className="flex items-center gap-2.5">
        <Image src="/favicon.svg" alt="" width={34} height={34} className="rounded-[10px]" unoptimized priority />
        <h1 className="text-lg font-semibold tracking-tight">Expense Tracker</h1>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={needsRetry ? onRetry : onOpenAccount}
          className="flex size-8 items-center justify-center gap-1.5 rounded-full border bg-card text-xs font-medium text-muted-foreground shadow-xs sm:w-auto sm:px-3"
          aria-label={`Sync status: ${s.label}`}
          title={s.label}
        >
          {sync === "offline" ? (
            <CloudOff className="size-3.5" />
          ) : sync === "error" ? (
            <RefreshCw className="size-3.5 text-destructive" />
          ) : (
            <span className={cn("size-2 rounded-full", s.dot)} />
          )}
          {/* Phones: the dot/icon alone; the word appears from the sm breakpoint up. */}
          <span className="hidden sm:inline">{s.label}</span>
        </button>
        <Button
          variant="outline"
          size="icon-lg"
          className={cn("rounded-full font-semibold text-primary", avatarUrl && "overflow-hidden p-0")}
          onClick={onOpenAccount}
          aria-label="Account"
        >
          {avatarUrl ? (
            <Avatar className="size-full after:hidden">
              {/* Google's image host rejects requests that carry a referrer. */}
              <AvatarImage src={avatarUrl} alt="" referrerPolicy="no-referrer" />
              <AvatarFallback className="bg-transparent font-semibold text-primary">
                {initial || <User />}
              </AvatarFallback>
            </Avatar>
          ) : (
            initial || <User />
          )}
        </Button>
      </div>
    </header>
  );
}
