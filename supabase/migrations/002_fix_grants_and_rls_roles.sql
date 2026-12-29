-- ============================================================
-- Planora Corrective Migration 002: Role Privileges & RLS Scope
-- Fixes: "permission denied for table plans" (and prevents the
-- same error on user_settings / profiles).
--
-- Run in: Supabase Dashboard -> SQL Editor -> New Query
-- Safe to run multiple times (idempotent). Does not delete data
-- or disable Row Level Security (RLS).
-- ============================================================

-- 1. Ensure authenticated users can access the public schema
grant usage on schema public to authenticated;

-- 2. Defense-in-depth: signed-out (anon/public) roles never read
--    or write user tables directly (Planora uses localStorage when signed out).
revoke all on table public.profiles from anon, public;
revoke all on table public.plans from anon, public;
revoke all on table public.user_settings from anon, public;

-- 3. Grant required DML privileges to the authenticated role.
--    Note: PostgreSQL checks table GRANTs BEFORE evaluating RLS policies;
--    missing GRANTs cause "permission denied for table plans" (42501).
grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.plans to authenticated;
grant select, insert, update, delete on table public.user_settings to authenticated;

-- 4. Keep Row Level Security enabled on all three tables
alter table public.profiles enable row level security;
alter table public.plans enable row level security;
alter table public.user_settings enable row level security;

-- 5. Ensure every RLS policy is explicitly scoped TO authenticated
--    and restricts every operation to the owning user via auth.uid().

-- Profiles (owner column: id)
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own"
  on public.profiles for delete
  to authenticated
  using (auth.uid() = id);

-- Plans (owner column: user_id)
drop policy if exists "plans_select_own" on public.plans;
create policy "plans_select_own"
  on public.plans for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "plans_insert_own" on public.plans;
create policy "plans_insert_own"
  on public.plans for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "plans_update_own" on public.plans;
create policy "plans_update_own"
  on public.plans for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "plans_delete_own" on public.plans;
create policy "plans_delete_own"
  on public.plans for delete
  to authenticated
  using (auth.uid() = user_id);

-- User Settings (owner column: user_id)
drop policy if exists "user_settings_select_own" on public.user_settings;
create policy "user_settings_select_own"
  on public.user_settings for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "user_settings_insert_own" on public.user_settings;
create policy "user_settings_insert_own"
  on public.user_settings for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "user_settings_update_own" on public.user_settings;
create policy "user_settings_update_own"
  on public.user_settings for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "user_settings_delete_own" on public.user_settings;
create policy "user_settings_delete_own"
  on public.user_settings for delete
  to authenticated
  using (auth.uid() = user_id);

-- ============================================================
-- Optional read-only verification queries (run separately):
--
-- select table_name, grantee, privilege_type
-- from information_schema.role_table_grants
-- where table_schema = 'public'
--   and table_name in ('profiles', 'plans', 'user_settings')
-- order by table_name, grantee, privilege_type;
--
-- select tablename, policyname, roles, cmd, qual, with_check
-- from pg_policies
-- where schemaname = 'public'
--   and tablename in ('profiles', 'plans', 'user_settings')
-- order by tablename, cmd;
--
-- select relname as table_name, relrowsecurity as rls_enabled
-- from pg_class
-- where relname in ('profiles', 'plans', 'user_settings')
--   and relnamespace = 'public'::regnamespace;
-- ============================================================
