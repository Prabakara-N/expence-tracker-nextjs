"use client";

import { ChevronDown, CloudOff, RefreshCw, User } from "lucide-react";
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
  /** The space being viewed, shown as the title; tapping it opens the space list. */
  space: { emoji: string; name: string };
  onOpenSpaces: () => void;
  onRetry: () => void;
  onOpenAccount: () => void;
}

export function AppHeader({ sync, initial, avatarUrl, space, onOpenSpaces, onRetry, onOpenAccount }: Props) {
  const s = SYNC[sync];
  const needsRetry = sync === "error" || sync === "offline";
  return (
    <header className="sticky top-0 z-20 -mx-4 mb-1 flex items-center justify-between bg-background/80 px-4 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-3 backdrop-blur-xl">
      <div className="flex min-w-0 items-center gap-2.5">
        <Image src="/favicon.svg" alt="" width={34} height={34} className="shrink-0 rounded-[10px]" unoptimized priority />
        <h1 className="min-w-0">
          <button
            type="button"
            onClick={onOpenSpaces}
            className="flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-left text-[15px] leading-tight font-semibold tracking-tight transition-colors active:bg-muted"
            aria-label={`Space: ${space.name}. Switch space`}
          >
            <span aria-hidden>{space.emoji}</span>
            {/* Wraps only between words (never mid-word); names are capped at 20 characters. */}
            <span className="text-balance">{space.name}</span>
            <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
          </button>
        </h1>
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
