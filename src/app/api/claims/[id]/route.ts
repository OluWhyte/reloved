import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { mapClaim, mapListing } from "@/lib/mappers";

const Patch = z.object({
  action: z.enum(["choose", "pay", "confirm_pickup", "dispatch", "confirm_receipt"]),
  /** Handover code the donor showed the recipient (required on confirm_receipt). */
  code: z.string().trim().min(1).max(12).optional(),
});

/**
 * The 6-digit code that proves a handover happened, wherever it lives.
 *
 * Signed-in donors keep theirs on the listing row. A promoted guest listing has
 * **no** code in `listings` — the guest's code stays in `guest_listings`, the
 * service-role-only quarantine table — so reading it needs the service role.
 * That is deliberate: the guest typed their phone number into a public form, and
 * the quarantine row is the only record tying a listing to a person. The code is
 * both the handover proof (the admin reads it to the recipient) and the token a
 * guest quotes later to claim a submission as theirs.
 *
 * Returns null when neither side has a code — the caller must refuse instead of
 * waving the handover through.
 */
async function resolveHandoverCode(listing: {
  delivery_code?: string | null;
  guest_listing_id?: string | null;
}): Promise<string | null> {
  if (listing.delivery_code) return String(listing.delivery_code);
  if (!listing.guest_listing_id) return null;

  const adminClient = createAdminClient();
  const { data, error } = await adminClient
    .from("guest_listings")
    .select("delivery_code")
    .eq("id", String(listing.guest_listing_id))
    .maybeSingle();

  if (error || !data?.delivery_code) return null;
  return String(data.delivery_code);
}

/**
 * Claim state machine (recipient / donor side).
 *
 *   pending --choose--> locked --pay--> paid --confirm_pickup--> pickup_confirmed
 *                          \___________________ confirm_receipt ___________________/
 *                                                  v
 *                                              delivered  (+1 donor point)
 *
 * Points rule: the donor's Reloved Point is awarded when a handover is actually
 * confirmed — by the recipient (with the handover code) or by an admin marking
 * it delivered from /admin/claims. Dispatch alone never awards it, and delivery
 * is applied through a conditional update that matches zero rows on a repeat
 * call, so a point can never be granted twice.
 *
 * The handover code is required on every listing, guest listings included — see
 * `resolveHandoverCode`. There is no path where a recipient can close a handover
 * on their own word.
 */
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
  const code = parsed.data.code?.trim();

  // ---- Authorization -------------------------------------------------------
  // choose          -> only the donor of the listing
  // pay             -> only the recipient of this claim
  // confirm_pickup  -> only the recipient of this claim
  // dispatch        -> admin-only action; blocked here (use the admin route)
  // confirm_receipt -> only the recipient of this claim (with the handover
  //                    code); admins close handovers from /api/admin/claims.
  //                    The donor deliberately cannot — see the branch below.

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
    // Only two parties can close a handover, and neither of them is the donor.
    //
    //   recipient -> holding the item, proves it with the code the donor showed
    //   admin     -> coordinates every handover; closes it from /admin/claims
    //                after phoning the donor to check the item really went out
    //
    // A donor confirming their own handover proves nothing — they are the party
    // with the incentive to claim the point, and "I gave it away" is not
    // evidence that anybody received it. It also made the code pointless on the
    // donor side: they own it, so asking them for it would be asking them to
    // copy a secret to themselves. When a recipient goes quiet, the admin is
    // the escape hatch, so the donor still has a path — it just runs through a
    // human check instead of a button.
    if (claim.recipient_id !== user.id) {
      return NextResponse.json(
        { error: "Only the recipient can confirm this handover — an admin will confirm it for you" },
        { status: 403 }
      );
    }

    // `locked` is accepted on purpose: an FCFS listing locks the moment someone
    // claims it, and plenty of handovers happen face-to-face right then — the
    // recipient is holding the item, the donor just let go of it, and nobody
    // marks an item received without holding it. Requiring `in_transit` would
    // strand every pickup flow. A repeat submit is short-circuited above, and
    // the conditional update below only ever matches pre-delivery rows.
    //
    // Idempotent repeat: an already-delivered claim is a success, not an
    // error. Double-clicks and retried requests must not surface a scary
    // failure for something that already happened, and since this branch only
    // reads, no point can be awarded twice. It sits above the code check on
    // purpose: once the item is delivered there is nothing left to prove.
    if (["delivered", "story_shared"].includes(claim.status)) {
      const settled = mapClaim(claim);
      if (!settled) return NextResponse.json({ error: "Claim not found" }, { status: 404 });
      return NextResponse.json({ claim: settled, listing: mapListing(listing) });
    }

    // Proof of handover: the 6-digit code changes hands with the item, and the
    // recipient types it here. Without it, "Confirm receipt" is a button anyone
    // can press from their sofa.
    //
    // Every listing has a code somewhere, so there is no exempt case:
    //
    //   signed-in donor -> listings.delivery_code, shown on the donor's own
    //                      dashboard at the handover
    //   guest donor     -> guest_listings.delivery_code, which never appears in
    //                      listings; the admin sees it in /admin/claims and
    //                      reads it to the recipient, or closes the claim
    //                      themselves after phoning the donor
    //
    // "The recipient can't get the code" is therefore an admin job, not a
    // reason to let them self-confirm — that is exactly the gap a code closes.
    // A listing with no code anywhere has nothing to prove with, so it is
    // refused too and routed to the admin rather than accepted on trust. That
    // case is now only reachable for a listing that never had one: since
    // 20250114000000_protect_completed_handovers.sql a guest submission cannot
    // be deleted while its listing exists, so the code cannot go missing from
    // under a live listing.
    const handoverCode = await resolveHandoverCode(listing);
    if (!handoverCode) {
      return NextResponse.json(
        { error: "This item has no handover code on file — an admin will confirm it for you" },
        { status: 403 }
      );
    }
    if (!code) {
      return NextResponse.json(
        { error: "Enter the handover code the donor gave you" },
        { status: 400 }
      );
    }
    if (code !== handoverCode) {
      return NextResponse.json(
        { error: "That handover code does not match" },
        { status: 403 }
      );
    }

    const confirmableStates = ["locked", "paid", "pickup_confirmed", "in_transit"];
    if (!confirmableStates.includes(claim.status)) {
      return NextResponse.json({ error: "Claim is not in a confirmable state" }, { status: 400 });
    }

    // Conditional update: only transitions when status is still pre-delivered.
    // If a double-submit races through, the second update matches 0 rows and
    // neither the listing nor the donor's points are touched again.
    const { data: updatedRows } = await supabase
      .from("claims")
      .update({ status: "delivered", delivered_at: new Date().toISOString() })
      .eq("id", id)
      .in("status", confirmableStates)
      .select("id");

    if (!updatedRows || updatedRows.length === 0) {
      // Already delivered — not an error, just return current state.
      const { data: currentClaim } = await supabase.from("claims").select("*").eq("id", id).single();
      const { data: currentListing } = await supabase.from("listings").select("*").eq("id", claim.listing_id).single();
      const mappedClaim = mapClaim(currentClaim);
      if (!mappedClaim) return NextResponse.json({ error: "Claim not found" }, { status: 404 });
      return NextResponse.json({ claim: mappedClaim, listing: mapListing(currentListing) });
    }

    // Same reason as the FCFS lock: RLS lets only the donor write a listing, so
    // a recipient's session would update zero rows and leave the item stuck in
    // 'locked'/'in_transit' after a completed handover. Service role closes it.
    const adminClient = createAdminClient();
    const { error: stampErr } = await adminClient
      .from("listings")
      .update({ status: "delivered", delivered_at: new Date().toISOString() })
      .eq("id", claim.listing_id);

    if (stampErr) {
      return NextResponse.json({ error: "Could not close the listing" }, { status: 500 });
    }

    // Atomic karma increment — no read needed, avoids a double-increment race.
    // Uses the service role because the recipient is writing to the donor's
    // profile. Guest listings (donor_id = null) have nobody to award.
    if (listing.donor_id) {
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

  const mappedClaim = mapClaim(updatedClaim);
  if (!mappedClaim) return NextResponse.json({ error: "Claim not found" }, { status: 404 });

  return NextResponse.json({
    claim: mappedClaim,
    listing: mapListing(updatedListing),
  });
}
