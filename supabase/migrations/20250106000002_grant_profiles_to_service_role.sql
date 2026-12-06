-- ============================================================
-- Migration: Grant table privileges to service_role and authenticated
--
-- Without explicit grants, service_role and authenticated roles
-- can't read/write profiles even with RLS disabled for service_role.
-- This was blocking profile creation in requireAuth and the listings FK.
-- ============================================================

grant select, insert, update on public.profiles to service_role, authenticated, anon;
grant select, insert, update, delete on public.listings to service_role, authenticated, anon;
grant select, insert, update, delete on public.claims to service_role, authenticated, anon;
grant select, insert, update, delete on public.thank_stories to service_role, authenticated, anon;
