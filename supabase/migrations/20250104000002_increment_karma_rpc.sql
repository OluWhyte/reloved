-- ============================================================
-- Migration: increment_karma RPC
--
-- Atomic karma increment so concurrent confirm_receipt calls
-- can't double-increment. Uses an UPDATE instead of read+write.
-- Called with service-role so it bypasses RLS (recipient writing
-- to donor's profile is a cross-user operation).
-- ============================================================

create or replace function public.increment_karma(user_id uuid)
returns void
language sql
security definer
as $$
  update public.profiles
  set karma_points = karma_points + 1
  where id = user_id;
$$;
