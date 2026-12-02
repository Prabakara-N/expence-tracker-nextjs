# Expense Tracker (Next.js)

A mobile-first expense tracker where every user has their own private data. You can install it to your home screen.

- **No sign-up needed.** Each visitor gets a private guest account automatically. Signing in with Google or an **email sign-in link** (no password) keeps the data and syncs it across devices.
- **Instant entries.** What you add appears immediately. A keyword guess shows right away, and AI refines the category in the background (✨).
- **AI on the server.** `app/api/categorize` uses OpenAI first, with Gemini as the fallback. Each user gets a daily limit, and the keys never reach the browser.
- **Insights by Week, Month, 3M, 6M or 1Y**, with a spending trend bar chart, a category donut, and tap-to-filter.
- **Works offline.** Changes are queued on the device and synced later. Deleting an entry offers Undo.

**Stack:** Next.js 16 (App Router, Cache Components) · React 19 · Tailwind v4 · shadcn/ui (Drawer, Chart, Sonner) · Aceternity UI (Background Gradient) · React Bits (CountUp, ShinyText) · Supabase (Auth + Postgres with row-level security).

## Setup

### 1. Supabase (free)
1. Create a project. In **SQL Editor**, run [`supabase/schema.sql`](supabase/schema.sql).
2. Go to **Authentication → Sign In / Providers**. Turn on **Allow anonymous sign-ins**, and keep **Email** enabled.
3. Email sign-in uses Supabase's default **Magic Link** and **Change Email Address** emails, so no template changes are needed. Set up **Authentication → URL Configuration** (see Deploy below), or the links will point to `localhost`.
4. Go to **Authentication → Emails → SMTP**. The built-in sender allows only a few emails per hour. Before real users, connect a provider such as Resend.

### 2. Environment
Copy `.env.example` to `.env.local` and fill in:
- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. These are safe in the browser.
- `OPENAI_API_KEY` and/or `GEMINI_API_KEY`. These are server only, so never prefix them with `NEXT_PUBLIC_`.

Without the Supabase values, the app runs in device-only mode with keyword categories.

### 3. Scripts
- `pnpm dev`: development server.
- `pnpm build && pnpm start`: production build and server.
- `pnpm test` / `pnpm coverage`: Vitest unit tests.
- `pnpm lint`: ESLint.

### 4. Deploy
Import the repo into Vercel and add the variables from `.env.example`. Open the URL on your phone and choose **Add to Home Screen**.

Then in Supabase, go to **Authentication → URL Configuration**. Without this, Google sign-in on Vercel sends you back to `localhost`:
- **Site URL**: your production URL, e.g. `https://your-app.vercel.app`.
- **Redirect URLs**: add `https://your-app.vercel.app/**` and `http://localhost:3000/**`. For preview deployments, also add `https://*-<your-vercel-team>.vercel.app/**`.

## Project layout
```
app/                     layout, page, manifest, icon.svg, api/categorize/route.ts
components/expense/      app UI (header, charts, drawers, list)
components/ui/           shadcn + Aceternity components
components/CountUp.tsx   React Bits (patched for Indian digit grouping)
hooks/                   use-auth (guest/email session), use-transactions (offline outbox + sync + AI)
lib/                     domain logic (dates, stats, categories, outbox), supabase/, server/
supabase/schema.sql      tables, RLS policies, AI usage counter
```
