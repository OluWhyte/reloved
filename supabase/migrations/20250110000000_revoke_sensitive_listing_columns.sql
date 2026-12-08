-- ============================================================
-- Migration: Revoke sensitive listing columns from the anon role
--
-- The API (src/lib/mappers.ts) already strips donor_phone, donor_email and
-- delivery_code from every public response. That is the primary defence, but
-- it only protects the API: nothing stopped a caller from talking to PostgREST
-- directly with the project's anon key:
--
--   GET /rest/v1/listings?select=donor_phone,delivery_code
--   -> [ { "donor_phone": "07030473033", "delivery_code": "164292" }, ... ]
--
-- which harvests every guest donor's phone number and the handover code that is
-- supposed to prove a physical handover. This migration closes that path for
-- the `anon` role.
--
-- This fixes WHICH COLUMNS anon may read. WHICH ROWS it may read is a separate
-- hole, closed by 20250111000000_close_anon_read_side_doors.sql — apply both.
--
-- Why column grants: PostgreSQL privileges are additive, and REVOKE on a single
-- column only removes a *column-level* grant — it is silently a no-op while the
-- role still holds table-level SELECT (granted in 20250106000002/003). So the
-- table grant is dropped and an explicit, safe column list is granted back.
--
-- The app keeps working because:
--   - GET /api/listings and GET /api/listings/:id select an explicit column
--     list instead of `select *` (PUBLIC_LISTING_COLUMNS in lib/mappers.ts);
--     the detail route adds the sensitive columns in a second query, and
--     only when the caller is the listing’s owner;
--   - owner views (?mine=true, donor dashboard) and the claim flow read the
--     sensitive columns with the session / service-role client, which are
--     `authenticated` / `service_role` — both untouched here.
--
-- Deliberately NOT changed: `authenticated` keeps table-level SELECT, because
-- the owner view and the confirm_receipt check read delivery_code through the
-- session client. A signed-in recipient can therefore still read that column
-- via PostgREST if they obtain the anon key, which is not shipped to the
-- browser (only NEXT_PUBLIC_* vars are, and the key is not one of them). The
-- follow-up that removes the column entirely is noted in the README roadmap:
-- move the secrets into their own table with an owner-only RLS policy.
--
-- Verify after applying (should return no donor_phone / delivery_code):
--   curl "$SUPABASE_URL/rest/v1/listings?select=*&limit=1" \
--     -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY"
-- and confirm the site still lists items:
--   curl "http://localhost:3000/api/listings"
-- ============================================================

-- Drop the table-wide read grant (anon never needs to write listings —
-- 20250106000003 already revoked INSERT/UPDATE/DELETE).
revoke select on public.listings from anon;

-- Grant back everything except the three sensitive columns.
grant select (
  id,
  donor_id,
  donor_name,
  title,
  description,
  category,
  condition,
  location,
  origin_story,
  photos,
  estimated_value,
  value_currency,
  selection_method,
  status,
  needs_review,
  locked_claim_id,
  locked_by_name,
  locked_at,
  delivered_at,
  created_at,
  updated_at
) on public.listings to anon;

comment on column public.listings.donor_phone is
  'Guest donor contact. Admin-only: never returned by public API responses and not readable by the anon role.';
comment on column public.listings.donor_email is
  'Guest donor contact. Admin-only: never returned by public API responses and not readable by the anon role.';
comment on column public.listings.delivery_code is
  'Handover code: proof that the item physically changed hands. Owner + admin only; the recipient types it in to confirm receipt.';
