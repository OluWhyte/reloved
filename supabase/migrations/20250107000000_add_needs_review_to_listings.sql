-- ============================================================
-- Migration: Add needs_review to listings
--
-- Guest listings go live immediately but are flagged for admin
-- review. Signed-in user listings are trusted and skip the queue.
-- ============================================================

alter table public.listings
  add column if not exists needs_review boolean not null default false;

-- Index for admin review queue
create index if not exists listings_needs_review_idx
  on public.listings(needs_review)
  where needs_review = true;
