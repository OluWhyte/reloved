import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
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

  // Filter by provenance code when asked: resolve it to guest_listings rows
  // first, then show the listings promoted from those submissions — *and* any
  // submission with that code that has not been reviewed yet, so "I listed this
  // yesterday" can be answered before the item is live.
  //
  // Both halves come from one read. Querying the code twice was the old shape,
  // and it made the pending half unreachable: the first query matched the row,
  // so the second branch never ran and a pending guest's own code returned an
  // empty result — the exact question the lookup exists to answer.
  let promotedIds: string[] | null = null;
  let pendingSubmissions: Array<Record<string, unknown>> = [];
  let submissions: Array<Record<string, unknown>> = [];

  if (code) {
    const { data: rowsData, error: codeError } = await supabase
      .from("guest_listings")
      .select(
        "id, title, donor_name, donor_phone, donor_email, delivery_code, review_status, reviewed_by, reviewed_at, promoted_listing_id, created_at"
      )
      .eq("delivery_code", code);

    if (codeError) return NextResponse.json({ error: codeError.message }, { status: 500 });

    const rows = rowsData ?? [];
    promotedIds = rows.filter((s) => s.review_status === "promoted").map((s) => s.id);
    pendingSubmissions = rows
      .filter((s) => s.review_status === "pending")
      .map((s) => ({
        id: s.id,
        title: s.title,
        donorName: s.donor_name,
        donorPhone: s.donor_phone ?? "",
        donorEmail: s.donor_email ?? "",
        deliveryCode: s.delivery_code,
        status: s.review_status,
        createdAt: s.created_at,
      }));

    // "Was this me, or did something approve it by itself?" is a question the
    // console has to answer, and `reviewed_by` is the only record of it. Resolve
    // the admin's name here so the answer is a person, not a uuid.
    const reviewerIds = [...new Set(rows.map((r) => r.reviewed_by).filter((x): x is string => Boolean(x)))];
    const reviewerNames = new Map<string, string>();
    if (reviewerIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, name")
        .in("id", reviewerIds);
      for (const p of profiles ?? []) reviewerNames.set(p.id, p.name ?? "");
    }

    submissions = rows.map((s) => ({
      id: s.id,
      title: s.title,
      status: s.review_status,
      createdAt: s.created_at,
      reviewedAt: s.reviewed_at ?? null,
      reviewedBy: s.reviewed_by ?? null,
      reviewedByName: s.reviewed_by ? reviewerNames.get(s.reviewed_by) ?? "unknown admin" : null,
      promotedListingId: s.promoted_listing_id ?? null,
    }));
  }

  // A code that matched nothing promoted has no listings to look up, and
  // `.in("guest_listing_id", [])` is not a valid filter — answer directly.
  if (promotedIds && promotedIds.length === 0) {
    return NextResponse.json({ listings: [], pendingSubmissions, submissions });
  }

  const baseColumns =
    "id, title, donor_id, donor_name, donor_phone, donor_email, category, condition, location, status, needs_review, selection_method, photos, estimated_value, value_currency, delivery_code, created_at, guest_listing_id";
  const guestEmbed = ", guest_listings ( donor_phone, donor_email, delivery_code, review_status )";

  const run = (select: string) => {
    let q = supabase
      .from("listings")
      .select(select)
      .order("created_at", { ascending: false });
    if (promotedIds) q = q.in("guest_listing_id", promotedIds);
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
    // Empty unless a ?code= search matched a submission that is still waiting:
    // worth showing next to "no listings found", because the reason there is no
    // listing is that nobody has approved it yet.
    pendingSubmissions,
    // The submissions behind that code — status and, crucially, who reviewed
    // them and when.
    submissions,
  });
}

/**
 * POST /api/admin/listings is not a thing; the take-down action lives on PATCH.
 *
 * PATCH /api/admin/listings
 * `{ id, action: "quarantine" }` hides a live listing: `needs_review = true`
 * takes it out of every public read at once (both listing endpoints filter on
 * it and the database's anon policy requires `needs_review = false`) and puts
 * it back in the review queue, where it can be re-approved or deleted.
 * `{ id, action: "restore" }` clears the flag again.
 *
 * This is the counterweight to approving a guest submission: without it the
 * console could publish an item and then had no way at all to take it back —
 * `listings` deletes are deliberately refused by the database once an item has
 * been handed over (20250114000000), and there is no delete endpoint. Flagging
 * is reversible, needs no migration, and keeps the photos and the row.
 */
const PatchSchema = z.object({
  id: z.string().uuid(),
  action: z.enum(["quarantine", "restore"]),
});

export async function PATCH(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin.ok) return admin.response;
  const { supabase } = admin;

  const parsed = PatchSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "id and action (quarantine|restore) required" }, { status: 400 });
  }

  const { id, action } = parsed.data;
  const needsReview = action === "quarantine";

  const { data, error } = await supabase
    .from("listings")
    .update({ needs_review: needsReview })
    .eq("id", id)
    .select("id, title, needs_review")
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Listing not found" }, { status: 404 });

  return NextResponse.json({
    ok: true,
    listing: data,
    message: needsReview
      ? "Taken down — it is now in the review queue and hidden from the public"
      : "Listing is live again",
  });
}
