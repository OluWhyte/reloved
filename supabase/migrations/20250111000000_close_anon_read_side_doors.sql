-- ============================================================
-- Migration: Close the anon read side doors on listings and claims
--
-- Companion to 20250110000000 (which revokes anon SELECT on
-- donor_phone / donor_email / delivery_code). That migration fixed *which
-- columns* anon can read. This one fixes *which rows*.
--
-- Measured against the live project with only the public anon key:
--
--   1. listings — the policy "Public can view all listings" is
--      `to anon, authenticated using (true)`. Confirmed by flipping one
--      listing to needs_review = true + status = 'locked' and reading it
--      back through PostgREST as anon: title, photos and location came
--      back. So the unmoderated guest-listing queue is world-readable
--      via the REST API even though /api/listings hides it. The app gate
--      (needs_review = false) only exists in application code.
--
--   2. claims — the policy "Public can view delivered claim stats" is
--      `to anon, authenticated using (status = 'delivered')`. It exists so
--      /api/impact/stats can count deliveries. But PostgREST does not know
--      about that intent: anon can select any column of any delivered
--      claim. Verified by inserting a throwaway delivered claim and reading
--      `?select=recipient_name,recipient_phone,admin_notes` with the anon
--      key — all three came back, including the internal admin note.
--      (Row deleted again; claims is back to 0 rows.)
--
-- Fixes:
--   * listings: anon keeps row access, but only to rows the app itself
--     treats as public (needs_review = false). `authenticated` is
--     unchanged — dashboards and the claim flow still read every status.
--   * claims: anon gets nothing. /api/impact/stats now uses the service-role
--     client server-side (same file, same aggregates, no PII in the
--     response), so the database no longer needs to hand claim rows to
--     anonymous callers to render public stats.
--
-- Deliberately NOT changed here:
--   * anon still reads thank_stories (the Impact Wall is public by design).
--     It does expose claim_id / recipient_id UUIDs; low severity, tracked
--     as its own item in the README roadmap.
--   * `authenticated` keeps table-level SELECT on listings, so any signed-in
--     user can read donor_phone / delivery_code through PostgREST directly
--     (RLS does not apply to column reads). Same roadmap item.
-- ============================================================

-- ---------- listings: rows are public only when the app would show them ----------

drop policy if exists "Public can view all listings" on public.listings;
-- also drop the two policies this migration creates, so re-running is safe
drop policy if exists "listings: authenticated read all" on public.listings;
drop policy if exists "listings: anon read approved" on public.listings;

-- Recreate for authenticated exactly as it was, so dashboard/claims reads
-- keep working. Dropped and recreated (rather than edited) so the role list
-- is unambiguous. Note this is the only SELECT policy `authenticated` has,
-- so it must not be dropped without a replacement.
create policy "listings: authenticated read all"
  on public.listings for select
  to authenticated
  using (true);

create policy "listings: anon read approved"
  on public.listings for select
  to anon
  using (needs_review is false);

-- ---------- claims: no anonymous row access at all ----------

drop policy if exists "Public can view delivered claim stats" on public.claims;

-- The policy is gone, but drop the grant too: RLS only filters rows the
-- caller is allowed to touch, and a future policy added by accident should
-- not silently reopen this.
revoke select on public.claims from anon;

-- ============================================================
-- Verify after applying
--
--   -- expect [] (or 42501 permission denied) instead of rows:
--   curl "$SUPABASE_URL/rest/v1/claims?select=recipient_phone,admin_notes" \
--        -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY"
--
--   -- expect only needs_review = false rows:
--   curl "$SUPABASE_URL/rest/v1/listings?select=id,status,needs_review" \
--        -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY"
--
--   -- the app must be unaffected:
--   curl localhost:3000/api/listings
--   curl localhost:3000/api/impact/stats
--   node scripts/smoke-claim-flow.mjs
--
-- Rollback
--   create policy "Public can view all listings" on public.listings
--     for select to anon, authenticated using (true);
--   grant select on public.claims to anon;
--   create policy "Public can view delivered claim stats" on public.claims
--     for select to anon, authenticated using (status = 'delivered');
-- ============================================================
