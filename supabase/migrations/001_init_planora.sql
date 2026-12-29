-- ============================================================
-- Planora Phase 4 Migration: Accounts, Plans & Settings + RLS
-- Run in: Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================

-- 1. Helper trigger function to maintain updated_at timestamps
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- 2. User Profiles (1:1 with auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default ''
    check (char_length(display_name) <= 80),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 3. Plans
create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  -- Preserves original localStorage/backup plan ID for idempotent import & dedup
  client_id text not null check (char_length(trim(client_id)) > 0),
  title text not null check (char_length(trim(title)) between 1 and 300),
  description text not null default '' check (char_length(description) <= 4000),
  date date not null,
  start_time text not null check (start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  end_time text not null check (end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  category text not null default 'Personal'
    check (category in ('Personal', 'Work', 'Learning', 'Health', 'Meeting', 'Other')),
  priority text not null default 'medium'
    check (priority in ('low', 'medium', 'high')),
  reminder_minutes integer null
    check (reminder_minutes is null or (reminder_minutes >= 0 and reminder_minutes <= 43200)),
  completed boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint plans_end_after_start check (end_time > start_time),
  constraint plans_user_client_id_unique unique (user_id, client_id)
);

create index if not exists idx_plans_user_date on public.plans (user_id, date);
create index if not exists idx_plans_user_completed on public.plans (user_id, completed);

drop trigger if exists trg_plans_updated_at on public.plans;
create trigger trg_plans_updated_at
  before update on public.plans
  for each row execute function public.set_updated_at();

-- 4. User Settings (1:1 with auth.users)
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default ''
    check (char_length(display_name) <= 80),
  time_format text not null default '12h'
    check (time_format in ('12h', '24h')),
  week_start text not null default 'sunday'
    check (week_start in ('sunday', 'monday')),
  default_category text not null default 'Personal'
    check (default_category in ('Personal', 'Work', 'Learning', 'Health', 'Meeting', 'Other')),
  default_start_time text not null default '09:00'
    check (default_start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  default_end_time text not null default '10:00'
    check (default_end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  default_reminder_minutes integer null default 15
    check (
      default_reminder_minutes is null
      or (default_reminder_minutes >= 0 and default_reminder_minutes <= 43200)
    ),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint user_settings_end_after_start check (default_end_time > default_start_time)
);

drop trigger if exists trg_user_settings_updated_at on public.user_settings;
create trigger trg_user_settings_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();

-- 5. Auto-provision profile + default settings on new user signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  initial_name text;
begin
  initial_name := left(coalesce(trim(new.raw_user_meta_data ->> 'display_name'), ''), 80);

  insert into public.profiles (id, display_name)
  values (new.id, initial_name)
  on conflict (id) do nothing;

  insert into public.user_settings (user_id, display_name)
  values (new.id, initial_name)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 6. Enable Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.plans enable row level security;
alter table public.user_settings enable row level security;

-- Profiles policies
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own"
  on public.profiles for delete
  using (auth.uid() = id);

-- Plans policies
drop policy if exists "plans_select_own" on public.plans;
create policy "plans_select_own"
  on public.plans for select
  using (auth.uid() = user_id);

drop policy if exists "plans_insert_own" on public.plans;
create policy "plans_insert_own"
  on public.plans for insert
  with check (auth.uid() = user_id);

drop policy if exists "plans_update_own" on public.plans;
create policy "plans_update_own"
  on public.plans for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "plans_delete_own" on public.plans;
create policy "plans_delete_own"
  on public.plans for delete
  using (auth.uid() = user_id);

-- User settings policies
drop policy if exists "user_settings_select_own" on public.user_settings;
create policy "user_settings_select_own"
  on public.user_settings for select
  using (auth.uid() = user_id);

drop policy if exists "user_settings_insert_own" on public.user_settings;
create policy "user_settings_insert_own"
  on public.user_settings for insert
  with check (auth.uid() = user_id);

drop policy if exists "user_settings_update_own" on public.user_settings;
create policy "user_settings_update_own"
  on public.user_settings for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_settings_delete_own" on public.user_settings;
create policy "user_settings_delete_own"
  on public.user_settings for delete
  using (auth.uid() = user_id);
