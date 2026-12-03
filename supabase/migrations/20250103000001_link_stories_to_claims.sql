-- ============================================================
-- Migration: link thank_stories to claims
--
-- Adds claim_id to enforce data integrity:
-- - Every story must come from a real delivered claim
-- - Prevents duplicate stories for the same claim
-- - Admin can see which claims have shared stories
-- ============================================================

alter table public.thank_stories
  add column if not exists claim_id uuid references public.claims(id) on delete set null;

-- Index for looking up story by claim
create index if not exists stories_claim_id_idx on public.thank_stories(claim_id);

-- Unique constraint: one story per claim
create unique index if not exists stories_claim_id_unique
  on public.thank_stories(claim_id)
  where claim_id is not null;
