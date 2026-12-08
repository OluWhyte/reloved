/**
 * Storage conventions, in one place.
 *
 * Two buckets, two very different audiences:
 *
 *   listings/       public  — live listing photos, readable by anyone with the URL.
 *   guest-uploads/  private — guest photos that no admin has approved yet. RLS is
 *                             enabled with no policies and the bucket is created
 *                             `public = false`, so only the service role (the API)
 *                             can read or write it. Guests upload here, admins see
 *                             signed URLs on the review screen, and the API copies
 *                             the objects into `listings` only on approval.
 *
 * A guest submission therefore references its photos as a *bucket ref*
 * (`guest-uploads/guest/1712345678-ab12.jpg`), not a URL: there is no public URL
 * for an unapproved image, so nothing can leak it by accident. `POST /api/listings`
 * accepts public `listings` URLs from signed-in donors and staged refs from
 * guests, and never mixes the two.
 *
 * See supabase/migrations/20250112000000_guest_listing_quarantine.sql.
 */

export const PUBLIC_BUCKET = "listings";
export const STAGED_BUCKET = "guest-uploads";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

/** `${SUPABASE_URL}/storage/v1/object/public/listings/` */
export const PUBLIC_PHOTO_PREFIX = `${SUPABASE_URL}/storage/v1/object/public/${PUBLIC_BUCKET}/`;

/** Every staged ref starts with this — the bucket name, then the object path. */
export const STAGED_PREFIX = `${STAGED_BUCKET}/`;

/** Public URL for an object already in the public `listings` bucket. */
export function publicPhotoUrl(path: string): string {
  return `${PUBLIC_PHOTO_PREFIX}${path}`;
}

/** True for a URL pointing at an object in our public listings bucket. */
export function isPublicPhotoUrl(value: string): boolean {
  return value.startsWith(PUBLIC_PHOTO_PREFIX);
}

/** Object path inside the public bucket, or null if the URL is not ours. */
export function publicPathFromUrl(value: string): string | null {
  return isPublicPhotoUrl(value) ? value.slice(PUBLIC_PHOTO_PREFIX.length) : null;
}

/** True for a staged (unapproved) guest photo reference. */
export function isStagedRef(value: string): boolean {
  return value.startsWith(STAGED_PREFIX);
}

/** Object path inside the private staging bucket, or null. */
export function stagedPathFromRef(value: string): string | null {
  return isStagedRef(value) ? value.slice(STAGED_PREFIX.length) : null;
}
