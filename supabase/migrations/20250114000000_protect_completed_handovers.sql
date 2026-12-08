-- ============================================================
-- Migration: a completed handover is history, not deletable data
--
-- THE PRINCIPLE
-- Once a listing has actually been handed over — a claim reached `delivered`
-- or `story_shared` — the rows behind it stop being scratch data and become
-- the record of something that happened in the real world: this item left this
-- donor, arrived with this recipient, on this date, and a 6-digit code proved
-- it. Deleting any of that silently rewrites history (and the donor's karma
-- already counts it), so the database refuses.
--
-- WHY IT HAS TO BE IN THE DATABASE
-- Nothing in the app deletes a listing — there is no delete endpoint at all —
-- so every deletion of a closed journey comes from something with more power
-- than the app: the SQL editor, a service-role script, or a cascade. And the
-- cascades in this schema are precisely where it happens quietly:
--
--   claims.listing_id          -> on delete cascade
--   claims.recipient_id        -> on delete cascade
--   listings.donor_id          -> on delete cascade
--   listings.guest_listing_id  -> on delete set null
--
-- Deleting a person takes their listings and every claim on them; deleting a
-- listing takes its claims; deleting a guest submission nulls the link from
-- the listing and, with it, the only copy of the guest's contact details and
-- handover code. An API-route guard cannot see any of those paths, and there
-- is no route to put one in anyway. So the refusal lives in the tables.
--
-- WHAT IS REFUSED (BEFORE DELETE, the three rows that carry a journey)
--   listings        any listing with a delivered/story_shared claim
--   claims          any claim in delivered/story_shared
--   guest_listings  any submission a listing still points at — it holds the
--                   guest's contact details and the code resolveHandoverCode()
--                   reads back out at the handover
--
-- Everything else stays deletable: spam listings, mistyped submissions,
-- abandoned claims, rejected guest rows, test fixtures. This is not a blanket
-- "no deletes" rule, it is "you cannot un-receive an item".
--
-- THE DELIBERATE EXIT (purge)
-- History sometimes has to go: an erasure request, a test fixture, a bad seed.
-- That path exists, but it has to be asked for by name, in one statement, with
-- a service-role key:
--
--   select public.purge_listing('<listing uuid>');   -- one item + its claims
--   select public.purge_closed_handovers();          -- every closed journey
--
-- Both set `reloved.purge_journey` for the current transaction, which is the
-- only signal the triggers accept as "yes, I mean it". scripts/reset-data.mjs
-- and scripts/smoke-claim-flow.mjs use them; no app code does.
--
-- CONSEQUENCES WORTH KNOWING
--   * Deleting a person who has a closed handover now fails from the cascade,
--     with the listing/claim error. That is intended: erase the account, keep
--     the handover — or purge it explicitly, which is the erasure.
--   * A promoted guest submission can no longer be deleted while its listing
--     exists, so the handover code cannot go missing between the two rows.
--   * TRUNCATE is not guarded (row triggers do not fire on it). It is a
--     superuser action; scripts/reset-data.mjs deletes row by row and calls the
--     purge helper first.
-- ============================================================

-- ── 1. The purge signal ─────────────────────────────────────────────────────
-- Session-local flag, false by default. Read by every trigger below. Granted to
-- every role on purpose: it leaks nothing (it only reports a setting in the
-- caller's own transaction) and a trigger body calling it must not fail for a
-- lack of EXECUTE before it can produce its real error message.
create or replace function public.journey_purge_allowed()
returns boolean
language sql
stable
as $$
  select coalesce(current_setting('reloved.purge_journey', true), 'off') = 'on';
$$;

grant execute on function public.journey_purge_allowed()
  to public, anon, authenticated, service_role;

comment on function public.journey_purge_allowed() is
  'True only inside a deliberate purge (public.purge_listing / purge_closed_handovers). Every closed-journey delete guard checks it first.';

-- ── 2. A listing whose handover finished ────────────────────────────────────
create or replace function public.protect_completed_listing()
returns trigger
language plpgsql
as $$
declare
  v_closed int;
begin
  if public.journey_purge_allowed() then
    return old;
  end if;

  select count(*) into v_closed
    from public.claims
   where listing_id = old.id
     and status in ('delivered', 'story_shared');

  if v_closed > 0 then
    raise exception 'listing % has % completed handover(s) and cannot be deleted', old.id, v_closed
      using errcode = 'P0001',
            hint = 'The item was received, so this listing is part of the handover history. Leave it as the record, or scrub it deliberately with select public.purge_listing(''<uuid>'').';
  end if;

  return old;
end;
$$;

drop trigger if exists listings_protect_completed_handover on public.listings;
create trigger listings_protect_completed_handover
  before delete on public.listings
  for each row execute function public.protect_completed_listing();

comment on function public.protect_completed_listing() is
  'Refuses to delete a listing that has a delivered/story_shared claim: the item was received, so the listing is the record of it.';

-- ── 3. The claim that records the handover ──────────────────────────────────
-- Deleting the listing is already refused above (that fires before the cascade
-- reaches these rows), so this trigger exists for the other cascade: deleting
-- a recipient's profile would otherwise take their delivered claims with it and
-- leave the listing looking like it was never collected.
create or replace function public.protect_completed_claim()
returns trigger
language plpgsql
as $$
begin
  if public.journey_purge_allowed() then
    return old;
  end if;

  if old.status in ('delivered', 'story_shared') then
    raise exception 'claim % is a completed handover and cannot be deleted', old.id
      using errcode = 'P0001',
            hint = 'It is the proof this item changed hands. Keep it, or scrub it deliberately with select public.purge_listing(''<listing uuid>'').';
  end if;

  return old;
end;
$$;

drop trigger if exists claims_protect_completed_handover on public.claims;
create trigger claims_protect_completed_handover
  before delete on public.claims
  for each row execute function public.protect_completed_claim();

comment on function public.protect_completed_claim() is
  'Refuses to delete a delivered/story_shared claim, including via the recipient profile cascade.';

-- ── 4. The guest submission a live listing points at ────────────────────────
-- The quarantine row is the only copy of the guest's contact details and of the
-- handover code (listings.delivery_code is null for promoted guest rows).
-- Deleting it would leave a live listing nobody can prove came from anyone, and
-- no code to read out at the handover, so it is refused while a listing points
-- at it. Once the listing is gone the submission is deletable again.
create or replace function public.protect_promoted_guest_submission()
returns trigger
language plpgsql
as $$
begin
  if public.journey_purge_allowed() then
    return old;
  end if;

  if exists (select 1 from public.listings where guest_listing_id = old.id) then
    raise exception 'guest submission % still backs a live listing and cannot be deleted', old.id
      using errcode = 'P0001',
            hint = 'It holds the guest''s contact details and the handover code. Delete (or purge) the listing first, then this row.';
  end if;

  return old;
end;
$$;

drop trigger if exists guest_listings_protect_promoted on public.guest_listings;
create trigger guest_listings_protect_promoted
  before delete on public.guest_listings
  for each row execute function public.protect_promoted_guest_submission();

comment on function public.protect_promoted_guest_submission() is
  'Refuses to delete a guest submission a listing still references: it is the only record of who donated and the handover code.';

-- ── 5. The deliberate exit ──────────────────────────────────────────────────
-- One item's journey: its claims (delivered or not) and the listing itself.
-- The guest submission behind it is left alone on purpose — purging an item is
-- not the same as erasing the person who donated it — but it becomes deletable
-- once the listing is gone, which is what the guard in section 4 keys on.
create or replace function public.purge_listing(p_listing_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('reloved.purge_journey', 'on', true);

  delete from public.claims   where listing_id = p_listing_id;
  delete from public.listings where id         = p_listing_id;

  perform set_config('reloved.purge_journey', 'off', true);
  return true;
end;
$$;

-- Every closed journey at once, for the reset script. The cascade takes claims.
create or replace function public.purge_closed_handovers()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_removed int;
begin
  perform set_config('reloved.purge_journey', 'on', true);

  with gone as (
    delete from public.listings l
     where exists (
       select 1 from public.claims c
        where c.listing_id = l.id
          and c.status in ('delivered', 'story_shared')
     )
    returning l.id
  )
  select count(*) into v_removed from gone;

  perform set_config('reloved.purge_journey', 'off', true);
  return v_removed;
end;
$$;

revoke all on function public.purge_listing(uuid) from public, anon, authenticated;
revoke all on function public.purge_closed_handovers() from public, anon, authenticated;
grant execute on function public.purge_listing(uuid) to service_role;
grant execute on function public.purge_closed_handovers() to service_role;

comment on function public.purge_listing(uuid) is
  'Deliberate scrub: removes one listing and its claims, closed journey included. Service role only; the guards accept it because it sets reloved.purge_journey for the transaction.';
comment on function public.purge_closed_handovers() is
  'Deliberate bulk scrub for scripts/reset-data.mjs: removes every listing that has a delivered/story_shared claim. Returns how many listings went.';

-- ── 6. Verify ───────────────────────────────────────────────────────────────
-- All three of these must raise P0001 "cannot be deleted":
--   -- a delivered listing
--   delete from public.listings
--    where id in (select listing_id from public.claims where status = 'delivered');
--   -- the claim that recorded it
--   delete from public.claims where status = 'delivered';
--   -- the guest submission a live listing points at
--   delete from public.guest_listings
--    where id in (select guest_listing_id from public.listings where guest_listing_id is not null);
--
-- And this must still work — an abandoned claim is not a closed journey:
--   delete from public.claims where status = 'pending';
--
-- Expect false outside a purge, and a working delete inside one:
--   select public.journey_purge_allowed();
--   begin;
--     select public.purge_listing('<listing uuid>');
--   rollback;

-- ── Rollback ────────────────────────────────────────────────────────────────
-- drop trigger if exists guest_listings_protect_promoted on public.guest_listings;
-- drop trigger if exists claims_protect_completed_handover on public.claims;
-- drop trigger if exists listings_protect_completed_handover on public.listings;
-- drop function if exists public.purge_closed_handovers();
-- drop function if exists public.purge_listing(uuid);
-- drop function if exists public.protect_promoted_guest_submission();
-- drop function if exists public.protect_completed_claim();
-- drop function if exists public.protect_completed_listing();
-- drop function if exists public.journey_purge_allowed();
