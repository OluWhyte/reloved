-- ============================================================
-- Migration: add missing columns + fix RLS policies
--
-- The initial schema.sql was run directly against the DB before
-- migrations were set up, so the tables already exist but are
-- missing several columns added since then. This migration:
--   1. Adds all missing columns
--   2. Drops the old overly-permissive legacy policies
--   3. Ensures only the correct scoped policies remain
-- ============================================================


-- ── listings: add missing columns ────────────────────────────────────────────
alter table public.listings
  add column if not exists donor_name      text,
  add column if not exists donor_phone     text,
  add column if not exists donor_email     text,
  add column if not exists condition       text check (condition in ('Like New','Good','Fair','Poor')),
  add column if not exists estimated_value numeric not null default 0,
  add column if not exists value_currency  text    not null default 'NGN',
  add column if not exists locked_by_name  text;

-- Back-fill donor_name from profiles for existing rows
update public.listings l
set donor_name = p.name
from public.profiles p
where l.donor_id = p.id
  and l.donor_name is null;

-- Make donor_name not null now that it's filled
alter table public.listings
  alter column donor_name set not null;


-- ── claims: add missing columns ───────────────────────────────────────────────
alter table public.claims
  add column if not exists recipient_name text;

-- Back-fill recipient_name from profiles for existing rows
update public.claims c
set recipient_name = p.name
from public.profiles p
where c.recipient_id = p.id
  and c.recipient_name is null;

-- Make recipient_name not null now that it's filled
alter table public.claims
  alter column recipient_name set not null;


-- ── thank_stories: add missing columns ───────────────────────────────────────
alter table public.thank_stories
  add column if not exists listing_title  text,
  add column if not exists donor_name     text,
  add column if not exists recipient_name text;

-- Back-fill recipient_name from profiles for existing rows
update public.thank_stories s
set recipient_name = p.name
from public.profiles p
where s.recipient_id = p.id
  and s.recipient_name is null;

-- listing_title default for existing rows
update public.thank_stories
set listing_title = 'Item'
where listing_title is null;

alter table public.thank_stories
  alter column listing_title  set not null,
  alter column recipient_name set not null;


-- ── profiles: drop legacy columns not in our model ───────────────────────────
-- The old schema stored email/password on profiles; auth.users owns that now.
alter table public.profiles
  drop column if exists email,
  drop column if exists password;


-- ── Drop old overly-permissive legacy policies ────────────────────────────────
-- These were created before RLS was tightened. Each is replaced by the
-- scoped policies already present (applied in the initial schema run).

drop policy if exists "Profiles are viewable by everyone"    on public.profiles;
drop policy if exists "Listings are viewable by everyone"    on public.listings;
drop policy if exists "Claims viewable by authenticated users" on public.claims;
drop policy if exists "Stories are viewable by everyone"     on public.thank_stories;


-- ── Re-create any policies whose WITH CHECK was NULL (insert policies) ────────
-- The initial run created INSERT policies without WITH CHECK clauses because
-- the policies used `using` instead of `with check`. Drop and recreate them.

drop policy if exists "claims: recipient insert"  on public.claims;
drop policy if exists "listings: donor insert"    on public.listings;
drop policy if exists "profiles: owner insert"    on public.profiles;
drop policy if exists "stories: recipient insert" on public.thank_stories;

create policy "claims: recipient insert"
  on public.claims for insert
  with check (auth.uid() = recipient_id);

create policy "listings: donor insert"
  on public.listings for insert
  with check (auth.uid() = donor_id);

create policy "profiles: owner insert"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "stories: recipient insert"
  on public.thank_stories for insert
  with check (auth.uid() = recipient_id);


-- ── Indexes (idempotent) ──────────────────────────────────────────────────────
create index if not exists listings_status_idx      on public.listings(status);
create index if not exists listings_donor_id_idx    on public.listings(donor_id);
create index if not exists claims_listing_id_idx    on public.claims(listing_id);
create index if not exists claims_recipient_id_idx  on public.claims(recipient_id);
create index if not exists claims_status_idx        on public.claims(status);
create index if not exists stories_listing_id_idx   on public.thank_stories(listing_id);
create index if not exists stories_recipient_id_idx on public.thank_stories(recipient_id);
