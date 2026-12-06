-- ============================================================
-- Migration: Tighten grants — anon gets SELECT only
--
-- Previous migration (20250106000002) incorrectly gave anon
-- INSERT/UPDATE/DELETE on core tables. That lets unauthenticated
-- callers hit the Supabase REST API directly and write data.
-- RLS would catch most of it, but it's unnecessary exposure.
--
-- Correct model:
--   anon        → SELECT only (public browsing)
--   authenticated → SELECT + write (scoped by RLS per table)
--   service_role  → full access (server-side admin routes only,
--                   never exposed to the browser)
-- ============================================================

-- Revoke the over-broad anon writes
revoke insert, update, delete on public.profiles from anon;
revoke insert, update, delete on public.listings from anon;
revoke insert, update, delete on public.claims from anon;
revoke insert, update, delete on public.thank_stories from anon;

-- Ensure authenticated has the right write grants
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.listings to authenticated;
grant select, insert, update, delete on public.claims to authenticated;
grant select, insert on public.thank_stories to authenticated;

-- service_role already bypasses RLS so explicit grants just ensure
-- the role can reach the tables at all
grant all on public.profiles to service_role;
grant all on public.listings to service_role;
grant all on public.claims to service_role;
grant all on public.thank_stories to service_role;
