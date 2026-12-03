-- ============================================================
-- Migration: Tighten listings RLS
--
-- After migration 006 added "Public can view all listings" (anon, using(true)),
-- we now have three overlapping SELECT policies on listings:
--   1. "listings: public read available"  → anon, status = 'available'
--   2. "listings: auth read all"          → authenticated, any status
--   3. "Public can view all listings"     → anon + authenticated, any status (from 006)
--
-- Policy 3 supersedes 1 and 2. Drop 1 and 2 to remove the overlap and
-- make the intent explicit. Keep 3.
--
-- Also confirm write policies are tight:
--   - INSERT: only donor_id = auth.uid()         ✓ already correct
--   - UPDATE: only donor_id = auth.uid()         ✓ already correct
--   - DELETE: donors should be able to delete    → add this
--   - anon has NO write access                   ✓ no insert/update/delete policy for anon
-- ============================================================

-- Drop redundant read policies
drop policy if exists "listings: public read available" on public.listings;
drop policy if exists "listings: auth read all"         on public.listings;

-- Add donor delete (nice-to-have; donors can remove their own unlisted items)
create policy "listings: donor delete"
  on public.listings for delete
  using (auth.uid() = donor_id);
