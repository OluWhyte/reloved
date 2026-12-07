-- ============================================================
-- Migration: Add role column to profiles
--
-- Enables role-based admin access via Supabase user accounts.
-- Default is 'user'. Admins have role = 'admin'.
-- ============================================================

alter table public.profiles
  add column if not exists role text not null default 'user'
  check (role in ('user', 'admin'));

create index if not exists profiles_role_idx on public.profiles(role);
