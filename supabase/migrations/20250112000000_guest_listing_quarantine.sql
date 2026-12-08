-- ============================================================
-- Migration: Quarantine guest submissions in their own table
--
-- THE PROBLEM THIS CLOSES
-- A guest has no session, so their listing cannot be inserted under RLS
-- (`with check (auth.uid() = donor_id)` can never pass). The API therefore
-- writes it with the service-role client, which bypasses RLS entirely, and the
-- row lands in public.listings — the same table the public reads from.
--
-- Until now the only thing keeping it out of public view was a boolean
-- (`needs_review = true`) plus an app-level `.eq("needs_review", false)`
-- filter. That is one mistake away from publishing an unmoderated listing
-- *with a guest donor's phone number attached*. It has already failed once:
-- the anon SELECT policy was `to anon using (true)`, so the whole review queue
-- was world-readable (see 20250111000000). A boolean is not a boundary.
--
-- THE FIX
-- Guest submissions never enter public.listings. They land in
-- public.guest_listings, which is:
--   * RLS-enabled with NO policies (so no policy can ever be added that opens
--     it by accident — deny stays the default), and
--   * explicitly revoked from anon + authenticated, so even if a policy were
--     added later, PostgREST still answers 42501 for those roles.
-- Only service_role (which bypasses RLS) can touch it, i.e. only our API.
--
-- An admin then promotes an accepted submission with promote_guest_listing(),
-- which copies the PUBLIC fields into listings and keeps the guest's contact
-- details and the handover code here, admin-only, forever.
--
-- The photos are quarantined too (section 5): guest uploads go into the private
-- `guest-uploads` bucket, the API serves them to admins as short-lived signed
-- URLs, and they are copied into the public `listings` bucket only on approval.
-- Before this, the row was private but the image was public the moment the
-- guest clicked upload.
--
-- WHAT AN ATTACKER HOLDING THE ANON KEY SEES
--   GET /rest/v1/guest_listings                            -> 42501
--   GET /rest/v1/listings?select=donor_phone,delivery_code  -> 42501
--   GET /rest/v1/listings?needs_review=is.true              -> []
-- There is no "point of listing" window in which a guest-written row is
-- reachable from outside, because the row lives in a table nothing but the
-- service role can address.
--
-- THE CODE IS THE TRACEABILITY KEY
-- guest_listings.delivery_code is the 6-digit code the guest is shown when
-- they submit. It stays here (never in listings) and is the token a guest can
-- present to an admin to prove a listing is theirs — e.g. to have it taken
-- down, or to attach it to a new account. A claim traces back with:
--   claims.listing_id -> listings.guest_listing_id -> guest_listings
--   (contact details, code, who reviewed it, and when).
-- For guest listings the same code doubles as the handover proof: the recipient
-- never sees it on their own, so an admin reads it to them from /admin/claims
-- (or closes the claim themselves). confirm_receipt resolves it from here when
-- listings.delivery_code is null — see resolveHandoverCode() in
-- src/app/api/claims/[id]/route.ts. (An earlier version of that route exempted
-- guest listings from the code check altogether; this table is what let the gap
-- be closed without any schema change, which is why the code is kept here.)
--
-- DELIBERATE CONSEQUENCES
--   * listings.donor_phone / donor_email / delivery_code stay NULL for
--     promoted guest listings. Guest PII therefore also stops being readable
--     by the `authenticated` role, which still holds table-level SELECT on
--     listings (the gap only the listing_secrets split can close for
--     signed-in donors).
--   * listings.guest_listing_id links a promoted listing back to its
--     submission; the admin routes read the donor phone from here.
--   * needs_review stays on listings, but guest rows are never inserted with
--     it true any more — it is now only a manual quarantine flag an admin can
--     set on a signed-in donor's listing.
--
-- Apply BEFORE deploying the matching API change: from that commit on,
-- POST /api/listings writes guests to guest_listings. The migration itself is
-- additive and safe to run while the old code is still live.
-- ============================================================

-- ── 1. The quarantine table ─────────────────────────────────────────────────
create table if not exists public.guest_listings (
  id                  uuid        primary key default gen_random_uuid(),
  -- Everything the guest typed, including the contact details the public may
  -- never see. Column names mirror listings so one mapper serves both.
  donor_name          text        not null,
  donor_phone         text        not null,
  donor_email         text,
  title               text        not null,
  description         text,
  category            text        not null,
  condition           text        not null check (condition in ('Like New','Good','Fair','Poor')),
  location            text        not null,
  origin_story        text,
  photos              text[]      not null default '{}',
  estimated_value     numeric     not null default 0,
  value_currency      text        not null default 'NGN',
  selection_method    text        not null default 'fcfs' check (selection_method in ('fcfs','manual')),
  -- Provenance token, shown to the guest once. Never copied into listings.
  delivery_code       text        not null default ((floor(random() * 900000) + 100000)::int)::text,
  -- pending -> promoted (a listings row exists) | rejected (never published)
  review_status       text        not null default 'pending'
                                  check (review_status in ('pending','promoted','rejected')),
  promoted_listing_id uuid,
  review_note         text,
  reviewed_by         uuid        references public.profiles(id) on delete set null,
  reviewed_at         timestamptz,
  -- Abuse triage: the throttle is per-IP, so record what we throttled on.
  submitted_ip        text,
  submitted_agent     text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- The admin queue reads pending rows oldest-first; the code index serves the
-- "the donor says their code is 482913" lookup in /api/admin/listings?code=.
create index if not exists guest_listings_review_status_idx
  on public.guest_listings (review_status, created_at);
create index if not exists guest_listings_delivery_code_idx
  on public.guest_listings (delivery_code);

-- ── 2. Lock it down ─────────────────────────────────────────────────────────
-- RLS on + zero policies = deny for every role RLS applies to. The REVOKE is
-- the belt to that braces: Supabase grants ALL on new public tables to
-- anon/authenticated by default, and privileges are additive, so a future
-- permissive policy would still be stopped at the privilege layer.
alter table public.guest_listings enable row level security;

revoke all on public.guest_listings from public;
revoke all on public.guest_listings from anon, authenticated;

grant all on public.guest_listings to service_role;

comment on table public.guest_listings is
  'Quarantine for guest (no-account) submissions. Service role only: RLS is enabled with no policies and the table is revoked from anon/authenticated, so nothing written here is reachable until an admin promotes it into public.listings.';

drop trigger if exists guest_listings_updated_at on public.guest_listings;
create trigger guest_listings_updated_at
  before update on public.guest_listings
  for each row execute function public.set_updated_at();

-- ── 3. Link promoted listings back to their submission ──────────────────────
alter table public.listings
  add column if not exists guest_listing_id uuid
    references public.guest_listings(id) on delete set null;

-- Unique: one submission is promoted at most once, so this link is
-- one-to-one — which also makes PostgREST embed `guest_listings` as an object
-- rather than an array. Postgres allows many NULLs here (signed-in donors).
do $do$
begin
  if not exists (
    select 1 from pg_constraint
     where conname = 'listings_guest_listing_id_key'
       and conrelid = 'public.listings'::regclass
  ) then
    alter table public.listings
      add constraint listings_guest_listing_id_key unique (guest_listing_id);
  end if;
end;
$do$;

-- Promoted guest listings carry no delivery_code (it stays in the quarantine
-- table), so the column has to accept NULL. Listings owned by a signed-in
-- donor still always get one from the API.
alter table public.listings alter column delivery_code drop not null;

comment on column public.listings.guest_listing_id is
  'Set when this listing was promoted from public.guest_listings. The guest contact details and provenance code live in that row, admin-only.';

-- ── 4. Promote / reject, atomically ─────────────────────────────────────────
-- Both statements in one transaction, so an approve can never half-succeed and
-- leave an orphan listing. Idempotent: approving twice returns the same
-- listing id instead of creating a duplicate.
-- Drop the 2-argument shape first so a re-run can never leave two overloads
-- behind (PostgREST would then refuse the call as ambiguous).
drop function if exists public.promote_guest_listing(uuid, uuid);

-- p_photos: the API copies the staged guest photos into the public bucket
-- before promoting and passes the resulting public URLs here. The SQL itself
-- cannot copy object bytes (they live in S3, not in Postgres), so the copy is
-- the caller's job; when it is omitted the submission's own `photos` array is
-- used, which is correct for rows that already hold public URLs.
create or replace function public.promote_guest_listing(
  p_guest_id uuid,
  p_admin_id uuid default null,
  p_photos   text[] default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  g            public.guest_listings;
  v_listing_id uuid;
begin
  select * into g from public.guest_listings where id = p_guest_id for update;

  if not found then
    raise exception 'guest listing % not found', p_guest_id using errcode = 'P0002';
  end if;

  -- Already promoted: hand back the existing listing (double-click safe).
  if g.review_status = 'promoted' and g.promoted_listing_id is not null then
    return g.promoted_listing_id;
  end if;

  if g.review_status <> 'pending' then
    raise exception 'guest listing % is already %', p_guest_id, g.review_status
      using errcode = 'P0001';
  end if;

  -- Public fields only. donor_phone / donor_email / delivery_code are
  -- deliberately left behind: they stay in guest_listings, admin-only.
  insert into public.listings (
    donor_id, donor_name, donor_phone, donor_email, title, description, category,
    condition, location, origin_story, photos, estimated_value, value_currency,
    selection_method, status, needs_review, delivery_code, guest_listing_id
  ) values (
    null, g.donor_name, null, null, g.title, g.description, g.category,
    g.condition, g.location, g.origin_story, coalesce(p_photos, g.photos),
    g.estimated_value, g.value_currency,
    'fcfs', 'available', false, null, g.id
  )
  returning id into v_listing_id;

  update public.guest_listings
     set review_status       = 'promoted',
         promoted_listing_id = v_listing_id,
         reviewed_by         = p_admin_id,
         reviewed_at         = now()
   where id = g.id;

  return v_listing_id;
end;
$$;

create or replace function public.reject_guest_listing(
  p_guest_id uuid,
  p_admin_id uuid default null,
  p_note     text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rows int;
begin
  -- Only pending rows can be rejected: a promoted submission is retracted via
  -- /api/admin/listings, so this can never orphan a live listing.
  update public.guest_listings
     set review_status = 'rejected',
         review_note   = coalesce(p_note, review_note),
         reviewed_by   = p_admin_id,
         reviewed_at   = now()
   where id = p_guest_id and review_status = 'pending';

  get diagnostics v_rows = row_count;
  return v_rows > 0;
end;
$$;

-- Functions are executable by PUBLIC by default in Postgres, which would let
-- anon call these over PostgREST RPC and approve their own submission. Revoke
-- first, then grant to the service role only.
revoke all on function public.promote_guest_listing(uuid, uuid, text[]) from public, anon, authenticated;
revoke all on function public.reject_guest_listing(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.promote_guest_listing(uuid, uuid, text[]) to service_role;
grant execute on function public.reject_guest_listing(uuid, uuid, text) to service_role;

-- ── 5. Private staging bucket for guest photos ───────────────────────────────
-- The row is quarantined by then, but on the old flow the *image* was not: a
-- guest photo went straight into the public `listings` bucket, so an abusive
-- picture was reachable by URL before any admin saw it. Guest uploads now land
-- in a private bucket that only the service role (the API) can address.
--
-- No policies are created on purpose: with RLS enabled and no policy, anon and
-- authenticated get nothing, and the API keeps working because it uses the
-- service-role key. On approval the API copies the objects into the public
-- `listings` bucket; on rejection it deletes them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'guest-uploads',
  'guest-uploads',
  false,
  3145728, -- 3 MB per file
  array['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update set public = false; -- re-running must never make it public

-- ── 6. Move guest PII that is already sitting in listings ───────────────────
-- Idempotent: only rows with no donor_id and no guest_listing_id yet, i.e.
-- guest listings created by the previous code path. One statement, so the
-- contact details are never in two tables at once for longer than a
-- transaction.
with moved as (
  insert into public.guest_listings (
    donor_name, donor_phone, donor_email, title, description, category, condition,
    location, origin_story, photos, estimated_value, value_currency,
    selection_method, delivery_code, review_status, promoted_listing_id,
    reviewed_at, created_at
  )
  select l.donor_name,
         coalesce(l.donor_phone, ''),
         l.donor_email,
         l.title, l.description, l.category, l.condition, l.location,
         l.origin_story, coalesce(l.photos, '{}'), l.estimated_value, l.value_currency,
         l.selection_method,
         coalesce(l.delivery_code, ((floor(random() * 900000) + 100000)::int)::text),
         'promoted',
         l.id,
         coalesce(l.updated_at, l.created_at),
         l.created_at
    from public.listings l
   where l.donor_id is null
     and l.guest_listing_id is null
  returning id, promoted_listing_id
)
update public.listings l
   set guest_listing_id = m.id,
       donor_phone      = null,
       donor_email      = null,
       delivery_code    = null
  from moved m
 where l.id = m.promoted_listing_id;

-- ── 7. Verify ───────────────────────────────────────────────────────────────
-- Expect zero rows — no guest listing should still carry contact details:
--   select id, donor_phone, delivery_code
--     from public.listings where donor_id is null;
-- Expect 42501 permission denied (anon key, no session):
--   curl "$SUPABASE_URL/rest/v1/guest_listings?select=*" \
--     -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY"
-- Expect 42501 as well: /rest/v1/rpc/promote_guest_listing
-- Expect the staging bucket to be private (public = false):
--   select id, public from storage.buckets where id = 'guest-uploads';

-- ── Rollback ────────────────────────────────────────────────────────────────
-- The PII move is not reversible in SQL (the old values were nulled). Restore
-- from a backup if you must go back, then:
--   drop function if exists public.reject_guest_listing(uuid, uuid, text);
--   drop function if exists public.promote_guest_listing(uuid, uuid, text[]);
--   alter table public.listings drop column if exists guest_listing_id;
--   alter table public.listings alter column delivery_code set not null;
--   drop table if exists public.guest_listings;
