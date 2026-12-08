-- ============================================================
-- Migration: the item outlives the account that listed it
--
-- THE PROBLEM
-- 20250101000000 declared the two relationships to a person as `on delete
-- cascade`:
--
--   listings.donor_id     -> on delete cascade
--   claims.recipient_id   -> on delete cascade
--
-- so closing an account closed the item with it. That has the priority
-- backwards. A listing is the record of a real object that changed hands, and a
-- delivered claim is the proof of the handover; the account is just someone's
-- login. Deleting a person must not rewrite what happened to the item — and in
-- practice the accounts that go are the disposable ones (a throwaway donor, a
-- recipient who signed up once for one table), which makes the cascade lose the
-- *valuable* row and keep nothing.
--
-- It also produced a confusing failure: after 20250114000000 the cascade would
-- hit the completed-handover guard and abort the whole account deletion, so
-- "erase this person" and "keep this handover" looked mutually exclusive. They
-- are not. Unlink, keep the item, record what happened.
--
-- THE FIX (two parts)
--
-- 1. Unlink instead of cascade. Both foreign keys become `on delete set null`,
--    and claims.recipient_id stops being `not null` (the column has to accept
--    the empty side of an unlinked claim). This is the same policy the schema
--    already applied to `thank_stories`, which has always survived the people
--    who wrote it — the cascade on listings/claims was the odd one out.
--
--    What a deleted account leaves behind:
--      listings.donor_id      -> null   title, photos, donor_name kept
--      listings.donor_phone   -> kept   the ops contact for an in-flight pickup
--      claims.recipient_id    -> null   recipient_name, recipient_phone kept
--      claims.status          -> kept   a delivered claim stays delivered
--
--    `donor_id` was already nullable (20250106000000, guest listings), so an
--    unlinked listing looks exactly like a guest listing to the app — a shape
--    every read path already handles. Karma can no longer be credited to the
--    gone account, which the award path already guards with `if (listing.donor_id)`.
--
-- 2. Audit. Unlinking without a record turns "who donated this?" into an
--    unanswerable question the moment the profile row is gone, so a trigger
--    writes the deletion into `public.account_deletions` first: who went (id,
--    email, name, role), when, who ran it, and **the ids of the listings,
--    claims and stories that were kept**. Those ids are the link back from an
--    item to a person, which is the one thing the unlink would otherwise
--    destroy.
--
--    The capture point is `auth.users`, not `profiles`: when an account is
--    deleted the auth row goes first and the profile follows by cascade, so by
--    the time a `profiles` trigger runs there is nothing left to read the email
--    from. A `profiles` trigger is still installed as a fallback for a profile
--    deleted directly (without touching the auth row) — in that case the auth
--    row does still exist, so the email is readable there. Both writers are
--    idempotent per user, so the cascade pair produces one row, not two.
--
--    No phone number is copied into the audit row on purpose: the operational
--    contact already survives *on the item* (`listings.donor_phone`,
--    `claims.recipient_phone`), tied to the handover it belongs to, and
--    duplicating it in a second table would only spread the PII.
--
-- WHAT IS STILL REFUSED
-- 20250114000000 is untouched and still stands: a delivered listing, a
-- delivered claim and a live guest submission cannot be deleted. What changed
-- is that deleting a person no longer *tries* to delete them — it lets go
-- instead of taking the history with it. A real erasure ("remove this person
-- and their items") is still the deliberate path from that migration:
--
--   select public.purge_listing('<uuid>');        -- one item and its claims
--   delete from public.account_deletions where deleted_user_id = '<uuid>';
--
-- ============================================================

-- ── 1. A listing unlinks from a deleted donor ───────────────────────────────
-- Dropped and re-added rather than altered: a foreign key's delete action is
-- not an ALTER-able property. The constraint name is the one Postgres generated
-- for the inline reference in 20250101000000.
alter table public.listings drop constraint if exists listings_donor_id_fkey;

alter table public.listings
  add constraint listings_donor_id_fkey
  foreign key (donor_id) references public.profiles(id) on delete set null;

comment on constraint listings_donor_id_fkey on public.listings is
  'Unlinks on account deletion: the listing is the record of the item and survives its donor. See 20250115000000.';

-- ── 2. A claim unlinks from a deleted recipient ─────────────────────────────
-- `recipient_id` must accept null for that, and `recipient_name` /
-- `recipient_phone` (both already on the claim) are what keeps the handover
-- readable once it does.
alter table public.claims alter column recipient_id drop not null;

alter table public.claims drop constraint if exists claims_recipient_id_fkey;

alter table public.claims
  add constraint claims_recipient_id_fkey
  foreign key (recipient_id) references public.profiles(id) on delete set null;

comment on constraint claims_recipient_id_fkey on public.claims is
  'Unlinks on account deletion: a delivered claim is the proof of handover and survives its recipient. See 20250115000000.';

-- ── 3. The audit trail ──────────────────────────────────────────────────────
-- One row per deleted account. The `*_ids` arrays are the point of the table:
-- after the unlink there is no other way back from an item to the person who
-- listed it, so the trigger records the rows it left behind. Service role only —
-- this is an ops/forensic record, not something on the public or user surface.
create table if not exists public.account_deletions (
  id              uuid        primary key default gen_random_uuid(),
  -- One row per person, whichever trigger got there first; no foreign key on
  -- purpose, because the row this points at is gone by definition.
  deleted_user_id uuid        not null unique,
  email           text,
  name            text,
  role            text,
  listing_ids     uuid[]      not null default '{}',
  claim_ids       uuid[]      not null default '{}',
  story_ids       uuid[]      not null default '{}',
  -- auth.uid() of whoever ran the delete; null when it came from a service-role
  -- key (scripts, the auth admin API), which is the usual case.
  deleted_by      uuid,
  deleted_at      timestamptz not null default now()
);

alter table public.account_deletions enable row level security;
-- No policies: nobody reaches this table through the anon/authenticated keys.
revoke all on public.account_deletions from public, anon, authenticated;
grant all on public.account_deletions to service_role;

create index if not exists account_deletions_deleted_at_idx
  on public.account_deletions (deleted_at desc);
-- "which deletion kept this listing?" — the forensic query, in array form.
create index if not exists account_deletions_listing_ids_idx
  on public.account_deletions using gin (listing_ids);

comment on table public.account_deletions is
  'Audit trail for deleted accounts: who went, when, and the ids of the listings/claims/stories that were kept and unlinked. Service role only.';

-- ── 4a. Capture on the auth row: the only moment the email is readable ──────
-- BEFORE DELETE, because this is the last moment the person's rows can still be
-- counted as *theirs*: after the delete, `donor_id` and `recipient_id` are null
-- and the link is exactly what we are about to lose.
create or replace function public.record_account_deletion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_listings uuid[] := '{}';
  v_claims   uuid[] := '{}';
  v_stories  uuid[] := '{}';
  v_profile  public.profiles;
begin
  select * into v_profile from public.profiles where id = old.id;

  select coalesce(array_agg(id order by created_at), '{}')
    into v_listings from public.listings where donor_id = old.id;

  select coalesce(array_agg(id order by created_at), '{}')
    into v_claims from public.claims where recipient_id = old.id;

  select coalesce(array_agg(id order by created_at), '{}')
    into v_stories from public.thank_stories
   where donor_id = old.id or recipient_id = old.id;

  insert into public.account_deletions
    (deleted_user_id, email, name, role, listing_ids, claim_ids, story_ids, deleted_by)
  values
    (old.id, old.email, v_profile.name, v_profile.role,
     v_listings, v_claims, v_stories, auth.uid())
  on conflict (deleted_user_id) do nothing;

  return old;
end;
$$;

-- supabase_auth_admin owns auth.users, so this one can be refused depending on
-- the project's grants. It is attempted rather than required: without it the
-- fallback below still audits the deletion, just without the email.
do $$
begin
  drop trigger if exists on_auth_user_deleted on auth.users;
  create trigger on_auth_user_deleted
    before delete on auth.users
    for each row execute function public.record_account_deletion();
exception when insufficient_privilege then
  raise warning 'could not install on_auth_user_deleted (no privilege on auth.users); account_deletions will record the id/name/role but not the email';
end $$;

-- ── 4b. Fallback for a profile deleted directly ─────────────────────────────
-- No auth row involved, so the same capture runs here instead — and in this
-- path the auth row is still present, which is what makes the email readable.
-- `on conflict do nothing` keeps the cascade pair (auth row then profile) from
-- writing the deletion twice.
create or replace function public.record_profile_deletion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_listings uuid[] := '{}';
  v_claims   uuid[] := '{}';
  v_stories  uuid[] := '{}';
  v_email    text;
begin
  select coalesce(array_agg(id order by created_at), '{}')
    into v_listings from public.listings where donor_id = old.id;

  select coalesce(array_agg(id order by created_at), '{}')
    into v_claims from public.claims where recipient_id = old.id;

  select coalesce(array_agg(id order by created_at), '{}')
    into v_stories from public.thank_stories
   where donor_id = old.id or recipient_id = old.id;

  -- Best effort: the audit row must never be the reason an account cannot be
  -- erased, so a refusal here degrades to a null email instead of raising.
  begin
    select u.email into v_email from auth.users u where u.id = old.id;
  exception when others then
    v_email := null;
  end;

  insert into public.account_deletions
    (deleted_user_id, email, name, role, listing_ids, claim_ids, story_ids, deleted_by)
  values
    (old.id, v_email, old.name, old.role,
     v_listings, v_claims, v_stories, auth.uid())
  on conflict (deleted_user_id) do nothing;

  return old;
end;
$$;

drop trigger if exists profiles_record_deletion on public.profiles;
create trigger profiles_record_deletion
  before delete on public.profiles
  for each row execute function public.record_profile_deletion();

comment on function public.record_account_deletion() is
  'Before an auth user is deleted, records the deletion in public.account_deletions with the listings/claims/stories that were kept and unlinked (email included).';
comment on function public.record_profile_deletion() is
  'Fallback for a profile deleted without its auth row: the same audit row as record_account_deletion().';

-- ── 5. Verify ───────────────────────────────────────────────────────────────
-- Deleting a person must leave their items behind, unlinked, and leave a trail.
-- (Substitute a real user id; run inside a transaction and roll back.)
--   begin;
--     select id, title from public.listings where donor_id = '<user uuid>';
--     delete from auth.users where id = '<user uuid>';      -- the usual path
--     -- the same listing ids, now with no donor:
--     select id, donor_name, donor_phone from public.listings where id = any(
--       (select listing_ids from public.account_deletions where deleted_user_id = '<user uuid>'));
--     -- and the handover survived with its snapshotted recipient:
--     select id, recipient_id, recipient_name, recipient_phone, status from public.claims
--      where id = any((select claim_ids from public.account_deletions where deleted_user_id = '<user uuid>'));
--     select * from public.account_deletions where deleted_user_id = '<user uuid>';
--   rollback;
--
-- Expect: the same listing rows with donor_id is null, claims with recipient_id
-- is null and status unchanged, exactly one account_deletions row whose arrays
-- list them, and nothing deleted from listings/claims/thank_stories.

-- ── Rollback ────────────────────────────────────────────────────────────────
-- drop trigger if exists on_auth_user_deleted on auth.users;
-- drop trigger if exists profiles_record_deletion on public.profiles;
-- drop function if exists public.record_account_deletion();
-- drop function if exists public.record_profile_deletion();
-- drop table if exists public.account_deletions;
-- alter table public.claims drop constraint if exists claims_recipient_id_fkey;
-- delete from public.claims where recipient_id is null;  -- cannot be restored
-- alter table public.claims
--   add constraint claims_recipient_id_fkey
--   foreign key (recipient_id) references public.profiles(id) on delete cascade;
-- alter table public.claims alter column recipient_id set not null;
-- alter table public.listings drop constraint if exists listings_donor_id_fkey;
-- alter table public.listings
--   add constraint listings_donor_id_fkey
--   foreign key (donor_id) references public.profiles(id) on delete cascade;
