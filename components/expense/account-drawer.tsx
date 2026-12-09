"use client";

import { ChartNoAxesCombined, ChevronRight, Loader2, LogOut, Mail, MailCheck } from "lucide-react";
import { useState } from "react";
import SocialLinks from "@/components/expense/social-links";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AuthState } from "@/hooks/use-auth";
import { type EmailMode, isValidEmail } from "@/lib/supabase/auth";

const message = (err: unknown, fallback: string) => (err instanceof Error && err.message) || fallback;

interface EmailProps {
  onSendLink: (email: string) => Promise<EmailMode>;
}

function EmailLinkForm({ onSendLink }: EmailProps) {
  const [sentTo, setSentTo] = useState<{ email: string; mode: EmailMode } | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!isValidEmail(email)) return setError("Please enter a valid email");
    setBusy(true);
    setError("");
    try {
      const mode = await onSendLink(email);
      setSentTo({ email: email.trim().toLowerCase(), mode });
    } catch (err) {
      setError(message(err, "Couldn't send the link"));
    } finally {
      setBusy(false);
    }
  };

  if (sentTo) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border p-5 text-center" role="status">
        <span className="grid size-12 place-items-center rounded-full bg-primary/15 text-primary">
          <MailCheck className="size-6" />
        </span>
        <p className="font-semibold">Check your email</p>
        <p className="text-sm text-muted-foreground">
          We sent a sign-in link to <span className="font-medium text-foreground">{sentTo.email}</span>. Tap{" "}
          <span className="font-medium text-foreground">Sign in</span> in that email to finish.
        </p>
        <p className="text-xs text-muted-foreground">
          Open it in this browser on this device. The link works for 1 hour. Can&apos;t find it? Check spam.
          {sentTo.mode === "signin" && " This email already has an account, so entries on this device will be added to it."}
        </p>
        {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
        <div className="flex w-full justify-between">
          <Button
            type="button"
            variant="link"
            className="px-0"
            onClick={() => {
              setSentTo(null);
              setError("");
            }}
            disabled={busy}
          >
            Use a different email
          </Button>
          <Button type="button" variant="link" className="px-0" onClick={() => void send()} disabled={busy}>
            {busy && <Loader2 className="animate-spin" />} Resend link
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form className="flex flex-col gap-3" onSubmit={send} noValidate>
      <div className="grid gap-1.5">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="off"
          placeholder="you@example.com"
          className="h-12 text-base"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      <Button type="submit" size="lg" className="h-12" disabled={busy}>
        {busy ? <Loader2 className="animate-spin" /> : <Mail />} Email me a sign-in link
      </Button>
    </form>
  );
}

const GoogleLogo = () => (
  <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
    <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
    <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
    <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
    <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
  </svg>
);

function GoogleButton({ onGoogle }: { onGoogle: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      className="h-12 gap-2.5 text-base"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void onGoogle().finally(() => setBusy(false));
      }}
    >
      {busy ? <Loader2 className="animate-spin" /> : <GoogleLogo />} Continue with Google
    </Button>
  );
}

interface Props extends EmailProps {
  onGoogle: () => Promise<void>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  auth: AuthState;
  onSignOut: () => void;
  onOpenInsights: () => void;
}

export function AccountDrawer({ open, onOpenChange, auth, onSendLink, onGoogle, onSignOut, onOpenInsights }: Props) {
  const guest = auth.isAnonymous || !auth.email;
  let body: React.ReactNode;

  if (!auth.cloud) {
    body = (
      <p className="text-sm text-muted-foreground">
        Cloud sync isn&apos;t configured, so entries are saved on this device only. Add the Supabase
        settings (see README) to enable accounts and AI categories.
      </p>
    );
  } else if (guest) {
    body = (
      <>
        <div className="flex items-center gap-3 rounded-2xl bg-muted p-3.5">
          <Avatar className="size-11">
            <AvatarFallback className="bg-primary text-lg text-primary-foreground">👤</AvatarFallback>
          </Avatar>
          <div>
            <p className="font-semibold">Guest</p>
            <p className="text-xs text-muted-foreground">Saved to the cloud, but only reachable from this device.</p>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          Sign in to keep your data safe and use it on other devices. Everything you&apos;ve added stays.
        </p>
        <GoogleButton onGoogle={onGoogle} />
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          or sign in with an email link
          <span className="h-px flex-1 bg-border" />
        </div>
        {open && <EmailLinkForm onSendLink={onSendLink} />}
      </>
    );
  } else {
    body = (
      <>
        <div className="flex items-center gap-3 rounded-2xl bg-muted p-3.5">
          <Avatar className="size-11">
            {auth.avatarUrl && <AvatarImage src={auth.avatarUrl} alt="" referrerPolicy="no-referrer" />}
            <AvatarFallback className="bg-primary text-lg font-semibold text-primary-foreground">
              {auth.email[0]?.toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="truncate font-semibold">{auth.email}</p>
            <p className="text-xs text-muted-foreground">Synced across your devices.</p>
          </div>
        </div>
        <Button variant="outline" size="lg" className="h-11 text-destructive" onClick={onSignOut}>
          <LogOut /> Sign out
        </Button>
      </>
    );
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange} repositionInputs={false}>
      <DrawerContent className="mx-auto max-h-[94dvh] max-w-xl">
        <DrawerHeader>
          <DrawerTitle>Account</DrawerTitle>
          <DrawerDescription className="sr-only">Your account and sign-in</DrawerDescription>
        </DrawerHeader>
        <div className="flex flex-col gap-4 overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
          {body}
          <button
            type="button"
            onClick={onOpenInsights}
            className="flex items-center gap-3 rounded-2xl border p-3.5 text-left transition-colors active:bg-muted"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
              <ChartNoAxesCombined className="size-5" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-semibold">Insights</span>
              <span className="text-xs text-muted-foreground">Compare with last period · AI summary</span>
            </span>
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
          </button>
          <SocialLinks />
        </div>
      </DrawerContent>
    </Drawer>
  );
}
