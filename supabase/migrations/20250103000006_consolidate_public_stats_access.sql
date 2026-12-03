-- ============================================================
-- Migration: Consolidate public access for impact stats
--
-- This migration consolidates 20250103000002-20250103000005 which
-- were created iteratively to solve RLS issues:
-- 1. Allow anon role to read delivered claims (for counting stats)
-- 2. Allow anon role to read all listings (not sensitive, browsing is public anyway)
-- 3. Allow anon role to read thank_stories (Impact Wall is public)
-- 4. Grant table-level SELECT to anon (RLS alone isn't enough without base grants)
--
-- Final state after this migration:
-- - anon can SELECT from claims WHERE status = 'delivered'
-- - anon can SELECT from listings (all)
-- - anon can SELECT from thank_stories (all)
-- - Table grants are in place for anon + authenticated roles
-- ============================================================

-- Clean up: Drop any existing policies from incremental attempts
drop policy if exists "Public can view delivered claim stats" on public.claims;
drop policy if exists "Public can view listing stats for delivered items" on public.listings;
drop policy if exists "Public can view all listings" on public.listings;

-- Policy 1: Allow anon to read delivered claims for stats
-- (Used by /api/impact/stats to count delivered items)
create policy "Public can view delivered claim stats"
  on public.claims for select
  to anon, authenticated
  using (status = 'delivered');

-- Policy 2: Allow anon to read all listings
-- Listings themselves aren't sensitive (the app always showed available listings publicly).
-- The sensitive part is who can CLAIM, not who can VIEW.
-- This allows /api/impact/stats to join claims → listings to sum values.
create policy "Public can view all listings"
  on public.listings for select
  to anon, authenticated
  using (true);

-- Note: thank_stories already has a public read policy from initial schema,
-- so we don't need to add one here.

-- Table-level grants: RLS policies control row visibility, but anon still needs
-- base SELECT privilege on the tables to execute queries at all.
grant select on public.claims to anon, authenticated;
grant select on public.listings to anon, authenticated;
grant select on public.thank_stories to anon, authenticated;
