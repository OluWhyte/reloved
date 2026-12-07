-- ============================================================
-- Migration: Add audit timestamps
--
-- Funders and reports need a full audit trail:
-- - When items changed status (locked, delivered etc.)
-- - Exact delivery confirmation time
-- - When claims were last updated
-- ============================================================

-- listings: track when status last changed
alter table public.listings
  add column if not exists updated_at timestamptz,
  add column if not exists locked_at   timestamptz,
  add column if not exists delivered_at timestamptz;

-- claims: track key milestones
alter table public.claims
  add column if not exists updated_at    timestamptz,
  add column if not exists locked_at     timestamptz,
  add column if not exists delivered_at  timestamptz,
  add column if not exists released_at   timestamptz;

-- Auto-update updated_at on every row change via trigger

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace trigger listings_updated_at
  before update on public.listings
  for each row execute function public.set_updated_at();

create or replace trigger claims_updated_at
  before update on public.claims
  for each row execute function public.set_updated_at();
