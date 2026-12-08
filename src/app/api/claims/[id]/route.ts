import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";

const Patch = z.object({
  action: z.enum(["choose", "pay", "confirm_pickup", "dispatch", "confirm_receipt"]),
});

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { user, supabase } = auth;

  const { id } = await ctx.params;
  const body = await req.json().catch(() => null);
  const parsed = Patch.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  const { data: claim, error: claimErr } = await supabase
    .from("claims")
    .select("*")
    .eq("id", id)
    .single();

  if (claimErr || !claim) {
    return NextResponse.json({ error: "Claim not found" }, { status: 404 });
  }

  const { data: listing, error: listingErr } = await supabase
    .from("listings")
    .select("*")
    .eq("id", claim.listing_id)
    .single();

  if (listingErr || !listing) {
    return NextResponse.json({ error: "Listing not found" }, { status: 404 });
  }

  const action = parsed.data.action;

  // ── Authorization checks ────────────────────────────────────────────────────
  // choose   → only the donor of the listing
  // pay      → only the recipient of this claim
  // confirm_pickup → only the recipient of this claim
  // dispatch → admin-only action; blocked here (use admin route)
  // confirm_receipt → only the recipient of this claim

  if (action === "choose") {
    if (listing.donor_id !== user.id) {
      return NextResponse.json({ error: "Only the donor can choose a recipient" }, { status: 403 });
    }
    if (listing.selection_method !== "manual") {
      return NextResponse.json({ error: "This listing uses first-come-first-served selection" }, { status: 400 });
    }
    if (listing.status !== "available") {
      return NextResponse.json({ error: "Listing is already locked" }, { status: 409 });
    }

    await supabase
      .from("claims")
      .update({ status: "locked", is_chosen: true, locked_at: new Date().toISOString() })
      .eq("id", id);
    await supabase
      .from("listings")
      .update({ status: "locked", locked_claim_id: id, locked_by_name: claim.recipient_name, locked_at: new Date().toISOString() })
      .eq("id", claim.listing_id);

  } else if (action === "pay") {
    if (claim.recipient_id !== user.id) {
      return NextResponse.json({ error: "Only the recipient can pay" }, { status: 403 });
    }
    if (claim.delivery_method !== "courier") {
      return NextResponse.json({ error: "Only courier claims require payment" }, { status: 400 });
    }
    if (claim.status !== "locked") {
      return NextResponse.json({ error: "Claim must be locked before payment" }, { status: 400 });
    }

    await supabase
      .from("claims")
      .update({ status: "paid" })
      .eq("id", id);

  } else if (action === "confirm_pickup") {
    if (claim.recipient_id !== user.id) {
      return NextResponse.json({ error: "Only the recipient can confirm pickup" }, { status: 403 });
    }
    if (!["locked", "paid"].includes(claim.status)) {
      return NextResponse.json({ error: "Claim must be locked or paid before confirming pickup" }, { status: 400 });
    }

    await supabase
      .from("claims")
      .update({ status: "pickup_confirmed" })
      .eq("id", id);

  } else if (action === "dispatch") {
    // Dispatch is an admin operation — reject from this user-facing route.
    return NextResponse.json(
      { error: "Dispatch must be performed by an admin" },
      { status: 403 }
    );

  } else if (action === "confirm_receipt") {
    if (claim.recipient_id !== user.id) {
      return NextResponse.json({ error: "Only the recipient can confirm receipt" }, { status: 403 });
    }
    if (!["paid", "pickup_confirmed", "in_transit", "locked"].includes(claim.status)) {
      return NextResponse.json({ error: "Claim is not in a confirmable state" }, { status: 400 });
    }

    // Conditional update: only transitions when status is still in a pre-delivered state.
    // If a double-submit races through, the second update matches 0 rows and is a no-op.
    const { data: updatedRows } = await supabase
      .from("claims")
      .update({ status: "delivered", delivered_at: new Date().toISOString() })
      .eq("id", id)
      .in("status", ["paid", "pickup_confirmed", "in_transit", "locked"])
      .select("id");

    if (!updatedRows || updatedRows.length === 0) {
      // Already delivered — not an error, just return current state.
      const { data: currentClaim } = await supabase.from("claims").select("*").eq("id", id).single();
      const { data: currentListing } = await supabase.from("listings").select("*").eq("id", claim.listing_id).single();
      return NextResponse.json({ claim: mapClaim(currentClaim), listing: mapListing(currentListing) });
    }

    await supabase
      .from("listings")
      .update({ status: "delivered", delivered_at: new Date().toISOString() })
      .eq("id", claim.listing_id);

    // Atomic karma increment — no read needed, avoids double-increment race.
    // Uses service-role because the recipient is writing to the donor's profile.
    if (listing.donor_id) {
      const adminClient = createAdminClient();
      await adminClient.rpc("increment_karma", { user_id: listing.donor_id });
    }
  }

  const { data: updatedClaim } = await supabase
    .from("claims")
    .select("*")
    .eq("id", id)
    .single();
  const { data: updatedListing } = await supabase
    .from("listings")
    .select("*")
    .eq("id", claim.listing_id)
    .single();

  return NextResponse.json({
    claim: mapClaim(updatedClaim),
    listing: mapListing(updatedListing),
  });
}

function mapClaim(r: Record<string, unknown>) {
  return {
    id: r.id,
    listingId: r.listing_id,
    recipientId: r.recipient_id,
    recipientName: r.recipient_name,
    deliveryMethod: r.delivery_method,
    status: r.status,
    isChosen: r.is_chosen,
    arrangedDate: r.arranged_date ?? null,
    adminNotes: r.admin_notes ?? "",
    releasedAt: r.released_at ?? null,
    createdAt: r.created_at,
  };
}

function mapListing(r: Record<string, unknown>) {
  return {
    id: r.id,
    donorId: r.donor_id,
    donorName: r.donor_name,
    title: r.title,
    description: r.description ?? "",
    category: r.category,
    condition: r.condition,
    location: r.location,
    originStory: r.origin_story ?? "",
    photos: r.photos ?? [],
    estimatedValue: r.estimated_value,
    valueCurrency: r.value_currency,
    selectionMethod: r.selection_method,
    status: r.status,
    needsReview: r.needs_review ?? false,
    lockedClaimId: r.locked_claim_id,
    lockedByName: r.locked_by_name,
    deliveryCode: r.delivery_code,
    createdAt: r.created_at,
  };
}
