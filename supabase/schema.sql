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

grant select, insert, update, delete on table public.expenses to authenticated;

-- Anonymous users also have the "authenticated" role, so these cover both.`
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

-- ─── Spaces: separate ledgers (trip, family, friends…). Personal = expenses.space_id is null ───
create table if not exists public.spaces (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 40),
  kind       text not null check (kind in ('trip', 'family', 'friends', 'custom')),
  emoji      text not null default '📁' check (char_length(emoji) <= 16),
  budget     numeric(14, 2) check (budget is null or (budget > 0 and budget <= 10000000000)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists spaces_user_idx on public.spaces (user_id, created_at);

alter table public.spaces enable row level security;

-- Newer Supabase projects don't expose new tables to the Data API automatically.
-- Signed-in users (anonymous guests included) need these; RLS below still limits rows to the owner.
grant select, insert, update, delete on table public.spaces to authenticated;

drop policy if exists "spaces: read own" on public.spaces;
create policy "spaces: read own" on public.spaces
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "spaces: insert own" on public.spaces;
create policy "spaces: insert own" on public.spaces
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "spaces: update own" on public.spaces;
create policy "spaces: update own" on public.spaces
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "spaces: delete own" on public.spaces;
create policy "spaces: delete own" on public.spaces
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Entries point at their space. No foreign key on purpose: the app saves offline
-- and spaces/entries sync independently, so an entry may arrive before its space.
-- Rows stay private through the expenses RLS policies (user_id) either way.
alter table public.expenses add column if not exists space_id uuid;

create index if not exists expenses_user_space_date_idx on public.expenses (user_id, space_id, date desc);

-- Deleting a space deletes its entries (the app does this too; this covers other devices).
create or replace function public.delete_space_expenses()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.expenses where space_id = old.id and user_id = old.user_id;
  return old;
end;
$$;

drop trigger if exists spaces_delete_expenses on public.spaces;
create trigger spaces_delete_expenses
  after delete on public.spaces
  for each row execute function public.delete_space_expenses();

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
