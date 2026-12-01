-- Run once in Supabase Dashboard → SQL Editor.

-- ─── Expenses: one row per entry, owned by the signed-in (or anonymous) user ───
create table if not exists public.expenses (
  id              uuid primary key,
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title           text not null check (char_length(title) between 1 and 80),
  amount          numeric(14, 2) not null check (amount > 0 and amount <= 10000000000),
  type            text not null check (type in ('income', 'expense')),
  date            date not null,
  category        text not null check (char_length(category) <= 40),
  category_source text not null default 'keyword' check (category_source in ('keyword', 'ai', 'manual')),
  category_status text not null default 'done' check (category_status in ('pending', 'done')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists expenses_user_date_idx on public.expenses (user_id, date desc);

alter table public.expenses enable row level security;

-- New projects don't expose tables to the Data API automatically; grant explicitly.
-- Only "authenticated" (which includes anonymous sign-ins); "anon" stays locked out.
grant select, insert, update, delete on public.expenses to authenticated;

-- Anonymous users also have the "authenticated" role, so these cover both.
drop policy if exists "expenses: read own" on public.expenses;
create policy "expenses: read own" on public.expenses
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "expenses: insert own" on public.expenses;
create policy "expenses: insert own" on public.expenses
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "expenses: update own" on public.expenses;
create policy "expenses: update own" on public.expenses
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "expenses: delete own" on public.expenses;
create policy "expenses: delete own" on public.expenses
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ─── AI usage counter (per user per day) used by /api/categorize ───
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null default current_date,
  count   integer not null default 0,
  primary key (user_id, day)
);

-- RLS on with no policies: nobody can read/write it directly.
alter table public.ai_usage enable row level security;

-- Increments the caller's counter for today and returns the new count.
-- Calling it directly only ever raises your own count, so it can't be abused.
create or replace function public.bump_ai_usage()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_count integer;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  insert into public.ai_usage (user_id, day, count)
  values (auth.uid(), current_date, 1)
  on conflict (user_id, day) do update set count = public.ai_usage.count + 1
  returning count into new_count;
  return new_count;
end;
$$;

revoke execute on function public.bump_ai_usage() from public, anon;
grant execute on function public.bump_ai_usage() to authenticated;
