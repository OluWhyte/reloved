-- ============================================================
-- Reloved — initial schema migration
-- ============================================================

-- ── Enable UUID generation ────────────────────────────────────────────────────
create extension if not exists "pgcrypto";


-- ── profiles ─────────────────────────────────────────────────────────────────
create table if not exists public.profiles (
  id            uuid        primary key references auth.users(id) on delete cascade,
  name          text        not null,
  phone         text,
  karma_points  int         not null default 0,
  created_at    timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles: owner read"
  on public.profiles for select
  using (auth.uid() = id);

create policy "profiles: owner insert"
  on public.profiles for insert
  with check (auth.uid() = id);

create policy "profiles: owner update"
  on public.profiles for update
  using (auth.uid() = id);


-- ── listings ─────────────────────────────────────────────────────────────────
create table if not exists public.listings (
  id               uuid        primary key default gen_random_uuid(),
  donor_id         uuid        not null references public.profiles(id) on delete cascade,
  donor_name       text        not null,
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

create policy "listings: public read available"
  on public.listings for select
  using (status = 'available');

create policy "listings: auth read all"
  on public.listings for select
  using (auth.uid() is not null);

create policy "listings: donor insert"
  on public.listings for insert
  with check (auth.uid() = donor_id);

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

create policy "claims: recipient read own"
  on public.claims for select
  using (auth.uid() = recipient_id);

create policy "claims: donor read own listing claims"
  on public.claims for select
  using (
    exists (
      select 1 from public.listings l
      where l.id = listing_id and l.donor_id = auth.uid()
    )
  );

create policy "claims: recipient insert"
  on public.claims for insert
  with check (auth.uid() = recipient_id);

create policy "claims: recipient update own"
  on public.claims for update
  using (auth.uid() = recipient_id);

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

create policy "stories: public read"
  on public.thank_stories for select
  using (true);

create policy "stories: recipient insert"
  on public.thank_stories for insert
  with check (auth.uid() = recipient_id);


-- ── Indexes ───────────────────────────────────────────────────────────────────
create index if not exists listings_status_idx      on public.listings(status);
create index if not exists listings_donor_id_idx    on public.listings(donor_id);
create index if not exists claims_listing_id_idx    on public.claims(listing_id);
create index if not exists claims_recipient_id_idx  on public.claims(recipient_id);
create index if not exists claims_status_idx        on public.claims(status);
create index if not exists stories_listing_id_idx   on public.thank_stories(listing_id);
create index if not exists stories_recipient_id_idx on public.thank_stories(recipient_id);
