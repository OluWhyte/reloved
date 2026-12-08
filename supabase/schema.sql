-- ============================================================
-- Reloved — core schema snapshot (v1)
--
-- NOTE: this file captures the core tables as they were first
-- designed. The authoritative, ordered history is
-- `supabase/migrations/*.sql` (nullable guest donor_id, guest
-- contact columns, needs_review, profiles.role, audit timestamps, guest
-- submission quarantine (20250112000000), description nullable again
-- (20250113000000), closed-journey delete guards (20250114000000),
-- accounts unlink instead of cascading onto their items (20250115000000),
-- increment_karma RPC, storage bucket, tightened grants). Apply
-- the migrations — in filename order — on a fresh project.
--
-- Security model:
--   • API routes enforce all business logic and auth.
--   • RLS is a second enforcement layer — it mirrors the same
--     rules so raw DB access (dashboard, leaked anon key, etc.)
--     cannot read or mutate data beyond what a user owns.
--   • The service-role key (used only by admin API routes) bypasses
--     RLS by design; it is never sent to the browser.
-- ============================================================

-- ── Enable UUID generation ────────────────────────────────────────────────────
create extension if not exists "pgcrypto";


-- ── profiles ─────────────────────────────────────────────────────────────────
-- One row per auth.users entry. Created by the signup API route via upsert.

create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  name          text        not null,
  phone         text,
  karma_points  int         not null default 0,
  created_at    timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- A user can read their own profile.
create policy "profiles: owner read"
  on public.profiles for select
  using (auth.uid() = id);

-- A user can insert their own profile (signup upsert).
create policy "profiles: owner insert"
  on public.profiles for insert
  with check (auth.uid() = id);

-- A user can update their own profile (name, phone).
-- karma_points is updated only via the service role (admin client).
create policy "profiles: owner update"
  on public.profiles for update
  using (auth.uid() = id);


-- ── listings ─────────────────────────────────────────────────────────────────

create table if not exists public.listings (
  id               uuid        primary key default gen_random_uuid(),
  donor_id         uuid        not null references public.profiles(id) on delete cascade,
  donor_name       text        not null,
  -- Sensitive: guest contact + handover proof. Stripped from public API
  -- responses by src/lib/mappers.ts and not granted to the anon role
  -- (migrations/20250110000000_revoke_sensitive_listing_columns.sql).
  donor_phone      text,
  donor_email      text,
  title            text        not null,
  description      text,
  category         text        not null,
  condition        text        not null check (condition in ('Like New','Good','Fair','Poor')),
  location         text        not null,
  origin_story     text,
  photos           text[]      not null default '{}',
  estimated_value  numeric     not null default 0,
  value_currency   text        not null default 'NGN',
  selection_method text        not null default 'fcfs' check (selection_method in ('fcfs','manual')),
  status           text        not null default 'available'
                               check (status in ('available','locked','in_transit','delivered')),
  locked_claim_id  uuid,
  locked_by_name   text,
  delivery_code    text        not null,
  created_at       timestamptz not null default now()
);

alter table public.listings enable row level security;

-- Anyone (including anonymous visitors) can read available listings.
create policy "listings: public read available"
  on public.listings for select
  using (status = 'available');

-- Authenticated users can read any listing regardless of status
-- (needed for item detail pages on locked/delivered items).
create policy "listings: auth read all"
  on public.listings for select
  using (auth.uid() is not null);

-- Only the donor can insert a listing.
create policy "listings: donor insert"
  on public.listings for insert
  with check (auth.uid() = donor_id);

-- Only the donor can update their own listing.
create policy "listings: donor update"
  on public.listings for update
  using (auth.uid() = donor_id);


-- ── claims ───────────────────────────────────────────────────────────────────

create table if not exists public.claims (
  id              uuid        primary key default gen_random_uuid(),
  listing_id      uuid        not null references public.listings(id) on delete cascade,
  recipient_id    uuid        not null references public.profiles(id) on delete cascade,
  recipient_name  text        not null,
  delivery_method text        not null check (delivery_method in ('pickup','courier')),
  fee             int         not null default 0,
  distance_km     numeric     not null default 0,
  status          text        not null default 'pending'
                              check (status in (
                                'pending','locked','paid',
                                'pickup_confirmed','in_transit',
                                'delivered','story_shared'
                              )),
  is_chosen       boolean     not null default false,
  created_at      timestamptz not null default now()
);

alter table public.claims enable row level security;

-- Recipients can read their own claims.
create policy "claims: recipient read own"
  on public.claims for select
  using (auth.uid() = recipient_id);

-- Donors can read all claims on their listings.
create policy "claims: donor read own listing claims"
  on public.claims for select
  using (
    exists (
      select 1 from public.listings l
      where l.id = listing_id and l.donor_id = auth.uid()
    )
  );

-- Authenticated users can insert a claim for themselves.
create policy "claims: recipient insert"
  on public.claims for insert
  with check (auth.uid() = recipient_id);

-- Recipients can update their own claims (pay, confirm_pickup, confirm_receipt).
create policy "claims: recipient update own"
  on public.claims for update
  using (auth.uid() = recipient_id);

-- Donors can update claims on their own listings (choose action).
create policy "claims: donor update own listing claims"
  on public.claims for update
  using (
    exists (
      select 1 from public.listings l
      where l.id = listing_id and l.donor_id = auth.uid()
    )
  );


-- ── thank_stories ─────────────────────────────────────────────────────────────

create table if not exists public.thank_stories (
  id              uuid        primary key default gen_random_uuid(),
  listing_id      uuid        references public.listings(id) on delete set null,
  listing_title   text        not null,
  donor_name      text,
  donor_id        uuid        references public.profiles(id) on delete set null,
  recipient_id    uuid        references public.profiles(id) on delete set null,
  recipient_name  text        not null,
  note            text        not null,
  photo           text,
  created_at      timestamptz not null default now()
);

alter table public.thank_stories enable row level security;

-- Impact wall is public — anyone can read all stories.
create policy "stories: public read"
  on public.thank_stories for select
  using (true);

-- Only authenticated users can post a story, and only for themselves.
create policy "stories: recipient insert"
  on public.thank_stories for insert
  with check (auth.uid() = recipient_id);


-- ── Indexes ───────────────────────────────────────────────────────────────────

create index if not exists listings_status_idx       on public.listings(status);
create index if not exists listings_donor_id_idx     on public.listings(donor_id);
create index if not exists claims_listing_id_idx     on public.claims(listing_id);
create index if not exists claims_recipient_id_idx   on public.claims(recipient_id);
create index if not exists claims_status_idx         on public.claims(status);
create index if not exists stories_listing_id_idx    on public.thank_stories(listing_id);
create index if not exists stories_recipient_id_idx  on public.thank_stories(recipient_id);

-- Allow inserting new listings (for authenticated donors and guests)
create policy "listings: insert own"
  on public.listings for insert
  with check (auth.role() = 'anonymous' or auth.uid() is not null);
