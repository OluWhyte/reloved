/**
 * Shared row → API response mappers.
 *
 * Every listing route used to carry its own copy of `mapListing`, and the
 * copies drifted. Centralising the mapping also centralises the field
 * *visibility* rules, which are a privacy boundary: guest donors type a phone
 * number into a public form, so contact details must never appear in a
 * scrapeable JSON payload.
 */
import type { Claim, Listing } from "@/lib/types";

type Row = Record<string, unknown>;

/**
 * Columns every visitor may read from `public.listings`.
 *
 * The database revokes `donor_phone`, `donor_email` and `delivery_code` from
 * the `anon` role, so a `select *` issued by an anonymous client fails with
 * "permission denied" once that migration is applied. Public reads must ask for
 * this list instead. (The session-less Supabase client our API uses *is* the
 * anon role, so this matters even though the browser never touches PostgREST.)
 *
 * Written as one literal string (not a joined array) so the Supabase client can
 * still infer the row type from the select.
 */
export const PUBLIC_LISTING_COLUMNS =
  "id, donor_id, donor_name, title, description, category, condition, location, origin_story, photos, estimated_value, value_currency, selection_method, status, needs_review, locked_claim_id, locked_by_name, locked_at, delivered_at, created_at, updated_at" as const;

/** Columns only the listing's owner (or an admin) may read. */
export const OWNER_LISTING_COLUMNS = "donor_phone, donor_email, delivery_code";

/**
 * Who is asking for this listing?
 *
 * - `public` — anonymous visitor (or any non-owner). Donor contact details and
 *   the handover / delivery code are **omitted**.
 * - `owner`  — the donor who created the listing. Sees their own contact
 *   details and handover code (the guest success screen needs the code once).
 * - `admin`  — the operations team. Must be able to phone the donor and verify
 *   the handover code, so it sees everything.
 */
export type ListingView = "public" | "owner" | "admin";

const VIEW_FIELDS: Record<ListingView, { contact: boolean; deliveryCode: boolean }> = {
  public: { contact: false, deliveryCode: false },
  owner: { contact: true, deliveryCode: true },
  admin: { contact: true, deliveryCode: true },
};

/** Map a `listings` row to the API shape, honouring the viewer's visibility. */
export function mapListing(
  row: Row | null | undefined,
  view: ListingView = "public"
): Listing | null {
  if (!row) return null;

  const fields = VIEW_FIELDS[view];

  const listing: Listing = {
    id: String(row.id),
    donorId: (row.donor_id as string | null) ?? undefined,
    donorName: String(row.donor_name ?? ""),
    title: String(row.title ?? ""),
    description: String(row.description ?? ""),
    category: String(row.category ?? ""),
    condition: row.condition as Listing["condition"],
    location: String(row.location ?? ""),
    originStory: String(row.origin_story ?? ""),
    photos: (row.photos as string[] | null) ?? [],
    estimatedValue: Number(row.estimated_value ?? 0),
    valueCurrency: row.value_currency as Listing["valueCurrency"],
    selectionMethod: row.selection_method as Listing["selectionMethod"],
    status: row.status as Listing["status"],
    needsReview: Boolean(row.needs_review ?? false),
    lockedClaimId: (row.locked_claim_id as string | null) ?? undefined,
    lockedByName: (row.locked_by_name as string | null) ?? undefined,
    createdAt: String(row.created_at ?? ""),
  };

  if (fields.contact) {
    listing.donorPhone = (row.donor_phone as string | null) ?? undefined;
    listing.donorEmail = (row.donor_email as string | null) ?? undefined;
  }

  if (fields.deliveryCode) {
    listing.deliveryCode = (row.delivery_code as string | null) ?? undefined;
  }

  return listing;
}

/**
 * Read a Supabase embedded relationship defensively.
 *
 * PostgREST returns an object for a to-one relationship and an array for a
 * to-many one. `listings.guest_listing_id` is unique (see
 * 20250112000000), so `guest_listings` arrives as an object — but reading it
 * through this helper means the admin routes keep working whether the database
 * has the unique constraint yet or not.
 */
export function embeddedRow<T>(value: unknown): T | null {
  if (!value) return null;
  if (Array.isArray(value)) return (value[0] as T | undefined) ?? null;
  return value as T;
}

/** Map a `claims` row to the API shape. */
export function mapClaim(row: Row | null | undefined): Claim | null {
  if (!row) return null;

  const claim: Claim = {
    id: String(row.id),
    listingId: String(row.listing_id),
    // Null once the recipient's account has been deleted — the claim itself
    // stays (20250115000000), so this is absent, not the string "null".
    recipientId: (row.recipient_id as string | null) ?? undefined,
    recipientName: String(row.recipient_name ?? ""),
    deliveryMethod: row.delivery_method as Claim["deliveryMethod"],
    status: row.status as Claim["status"],
    isChosen: Boolean(row.is_chosen ?? false),
    arrangedDate: (row.arranged_date as string | null) ?? null,
    adminNotes: String(row.admin_notes ?? ""),
    releasedAt: (row.released_at as string | null) ?? null,
    createdAt: String(row.created_at ?? ""),
  };

  // Only the list endpoints embed `listings ( title )`; a single-claim response
  // (create, or a state transition) leaves it off rather than inventing one.
  const listing = embeddedRow<{ title?: string | null }>(row.listings);
  if (listing?.title) claim.listingTitle = listing.title;

  return claim;
}
