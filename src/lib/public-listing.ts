/**
 * Public read of a single listing — shared by the item page, its metadata and
 * its share card.
 *
 * All three need the same row, so it lives here rather than in `page.tsx`
 * (a page module may only export Next.js' own entry points) and is wrapped in
 * `use cache` so the three callers cost one query between them.
 *
 * Uses the anon client on purpose: no cookies means the cached entry is the
 * same for every visitor, and RLS keeps the private columns
 * (`donor_phone`, `donor_email`, `delivery_code`) out of what we read. Guest
 * listings awaiting moderation are never returned — the same rule the API
 * enforces in `GET /api/listings/[id]`.
 */
import { cacheLife, cacheTag } from "next/cache";
import { createAnonClient } from "@/lib/supabase/server";
import { mapListing, PUBLIC_LISTING_COLUMNS } from "@/lib/mappers";
import type { Listing } from "@/lib/types";

/** Cache tag for one listing — bump it to invalidate on edit/removal. */
export function listingCacheTag(id: string): string {
  return `listing-${id}`;
}

export async function getPublicListing(id: string): Promise<Listing | null> {
  "use cache";
  cacheTag(listingCacheTag(id));
  cacheLife("minutes");

  const supabase = createAnonClient();
  const { data, error } = await supabase
    .from("listings")
    .select(PUBLIC_LISTING_COLUMNS)
    .eq("id", id)
    .maybeSingle();

  // A malformed id, a deleted listing and a listing still awaiting review all
  // look identical to the public — and should.
  if (error || !data) return null;
  if (data.needs_review === true) return null;

  return mapListing(data, "public");
}
