-- ============================================================
-- Migration: Claim idempotency constraints
--
-- Prevents race conditions and duplicate data:
--
-- 1. One active claim per user per listing
--    A user can't claim the same listing twice, even under concurrent requests.
--    "Active" means any status other than a cancelled/released state (pending).
--    We use a partial unique index so a released claim (back to pending) can
--    be re-claimed by the same user in a future cycle if needed.
--    For now we keep it simple: one claim row per (listing_id, recipient_id).
--
-- 2. One locked claim per listing
--    Only one claim can be in "locked" status per listing at a time.
--    This prevents the FCFS TOCTOU race where two simultaneous requests
--    both pass the status check before either updates the listing.
-- ============================================================

-- Unique: one claim row per (listing, recipient) — prevents duplicate applications
create unique index if not exists claims_listing_recipient_unique
  on public.claims(listing_id, recipient_id);

-- Unique: only one locked claim per listing at a time
create unique index if not exists claims_one_locked_per_listing
  on public.claims(listing_id)
  where status = 'locked';
