import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { embeddedRow, mapListing } from "@/lib/mappers";
import type { Listing } from "@/lib/types";

/** Guest contact details, read from the quarantine table via the FK embed. */
type GuestContact = {
  donor_phone: string | null;
  donor_email: string | null;
  delivery_code: string | null;
  review_status?: string | null;
};

/** A `listings` row as selected by this route (before the guest embed merge). */
type AdminListingRow = {
  id: string;
  title: string;
  donor_id: string | null;
  donor_name: string;
  donor_phone: string | null;
  donor_email: string | null;
  category: string;
  condition: string;
  location: string;
  status: string;
  needs_review: boolean | null;
  selection_method: string;
  photos: string[] | null;
  estimated_value: number | null;
  value_currency: string;
  delivery_code: string | null;
  created_at: string;
  guest_listing_id?: string | null;
  guest_listings?: unknown;
};

/**
 * GET /api/admin/listings
 *
 * Admin-only. Unlike the public listing endpoints this uses the "admin" view:
 * it includes guest donor contact details, because phoning the donor is how the
 * team coordinates a handover, and the handover code, because the team verifies
 * it at pickup.
 *
 * Since 20250112000000 guest submissions live in `guest_listings`, so for a
 * promoted guest listing `listings.donor_phone` is NULL by design and the real
 * contact details are read from the embedded `guest_listings` row.
 *
 * ?code=482913 — every guest is shown a 6-digit provenance code when they
 * submit. This looks the submission up by that code, which is how the team
 * answers "the person who listed this is on the phone, is it theirs?".
 */
export async function GET(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin.ok) return admin.response;
  const { supabase } = admin;

  const code = new URL(req.url).searchParams.get("code")?.trim();

  // Filter by provenance code when asked: resolve it to guest_listings ids
  // first, then show the listings promoted from those submissions.
  let guestIds: string[] | null = null;
  if (code) {
    const { data: submissions, error: codeError } = await supabase
      .from("guest_listings")
      .select("id")
      .eq("delivery_code", code);

    if (codeError) return NextResponse.json({ error: codeError.message }, { status: 500 });

    guestIds = (submissions ?? []).map((s) => s.id);
    if (guestIds.length === 0) {
      // Also surface unreviewed submissions, so "I listed this yesterday" can be
      // answered before the item is live.
      const { data: pending } = await supabase
        .from("guest_listings")
        .select(
          "id, title, donor_name, donor_phone, donor_email, delivery_code, category, location, condition, estimated_value, value_currency, photos, created_at, review_status"
        )
        .eq("delivery_code", code)
        .eq("review_status", "pending");

      return NextResponse.json({
        listings: [],
        pendingSubmissions: (pending ?? []).map((s) => ({
          id: s.id,
          title: s.title,
          donorName: s.donor_name,
          donorPhone: s.donor_phone ?? "",
          donorEmail: s.donor_email ?? "",
          deliveryCode: s.delivery_code,
          status: s.review_status,
          createdAt: s.created_at,
        })),
      });
    }
  }

  const baseColumns =
    "id, title, donor_id, donor_name, donor_phone, donor_email, category, condition, location, status, needs_review, selection_method, photos, estimated_value, value_currency, delivery_code, created_at, guest_listing_id";
  const guestEmbed = ", guest_listings ( donor_phone, donor_email, delivery_code, review_status )";

  const run = (select: string) => {
    let q = supabase
      .from("listings")
      .select(select)
      .order("created_at", { ascending: false });
    if (guestIds) q = q.in("guest_listing_id", guestIds);
    return q;
  };

  let { data, error } = await run(baseColumns + guestEmbed);

  // PGRST200/PGRST205: `guest_listings` or the FK is not in the schema cache,
  // i.e. 20250112000000 has not been applied. Keep the page working, but say so
  // loudly — the donor phone will be missing for guest listings.
  if (error && (error.code === "PGRST200" || error.code === "PGRST205")) {
    console.error(
      "[admin/listings] guest_listings is not available, so guest contact details cannot be resolved. Apply supabase/migrations/20250112000000_guest_listing_quarantine.sql.",
      error.message
    );
    ({ data, error } = await run(baseColumns));
  }

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // The select string is built at runtime (it is retried without the embed), so
  // the row type has to be declared here rather than inferred from a literal.
  const rows = (data ?? []) as unknown as AdminListingRow[];

  return NextResponse.json({
    listings: rows
      .map((l) => {
        const guest = embeddedRow<GuestContact>(l.guest_listings);
        // A promoted guest listing has no contact details of its own — take them
        // from the submission it came from.
        return mapListing(
          {
            ...l,
            donor_phone: l.donor_phone ?? guest?.donor_phone ?? null,
            donor_email: l.donor_email ?? guest?.donor_email ?? null,
            delivery_code: l.delivery_code ?? guest?.delivery_code ?? null,
          },
          "admin"
        );
      })
      .filter((l): l is Listing => l !== null),
  });
}

