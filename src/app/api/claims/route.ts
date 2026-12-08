import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import type { Claim } from "@/lib/types";
import { mapClaim, mapListing } from "@/lib/mappers";

const CreateClaim = z.object({
  listingId: z.string().min(1),
  deliveryMethod: z.enum(["pickup", "courier"]),
});

export async function GET(req: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { user, supabase } = auth;

  const url = new URL(req.url);
  const listingId = url.searchParams.get("listingId");
  const status = url.searchParams.get("status");

  // Users can only read their own claims (as recipient or donor).
  // The listingId filter allows a donor to see claims on their listing —
  // RLS will enforce they own that listing.
  //
  // `listings ( title )` is embedded so a recipient's claim card can name the
  // item: the dashboard only knows the caller's *own* listings, which never
  // includes the listing they claimed, so a client-side lookup silently fell
  // back to the word "Item". One extra join beats an N+1 of listing fetches.
  let query = supabase
    .from("claims")
    .select("*, listings ( title )")
    .order("created_at", { ascending: false });

  if (listingId) {
    query = query.eq("listing_id", listingId);
  } else {
    // Default: return only this user's own claims as a recipient.
    query = query.eq("recipient_id", user.id);
  }

  if (status) query = query.eq("status", status);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({
    claims: (data ?? []).map((r) => mapClaim(r)).filter((c): c is Claim => c !== null),
  });
}

export async function POST(req: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { user, supabase } = auth;

  const body = await req.json().catch(() => null);
  const parsed = CreateClaim.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid claim payload" }, { status: 400 });
  }

  const d = parsed.data;

  // Load the listing — anon read is fine since listings are public.
  const { data: listing, error: listingErr } = await supabase
    .from("listings")
    .select("*")
    .eq("id", d.listingId)
    .single();

  if (listingErr || !listing) {
    return NextResponse.json({ error: "Listing not found" }, { status: 404 });
  }
  if (listing.status !== "available") {
    return NextResponse.json({ error: "This item is no longer available" }, { status: 409 });
  }
  if (listing.donor_id === user.id) {
    return NextResponse.json({ error: "You cannot claim your own listing" }, { status: 400 });
  }

  // Prevent duplicate claims.
  const { data: existing } = await supabase
    .from("claims")
    .select("id")
    .eq("listing_id", d.listingId)
    .eq("recipient_id", user.id)
    .maybeSingle();

  if (existing) {
    return NextResponse.json({ error: "Already applied for this item" }, { status: 409 });
  }

  // Fetch the recipient's profile name and phone.
  const { data: profile } = await supabase
    .from("profiles")
    .select("name, phone")
    .eq("id", user.id)
    .single();

  const recipientName = profile?.name ?? "User";
  const recipientPhone = profile?.phone ?? null;
  const isFirstComeFirstServed =
    listing.selection_method === "fcfs" && listing.status === "available";

  const { data: claim, error: claimErr } = await supabase
    .from("claims")
    .insert({
      listing_id: d.listingId,
      recipient_id: user.id,
      recipient_name: recipientName,
      recipient_phone: recipientPhone,
      delivery_method: d.deliveryMethod,
      fee: 0,
      distance_km: 0,
      status: isFirstComeFirstServed ? "locked" : "pending",
      is_chosen: isFirstComeFirstServed,
      locked_at: isFirstComeFirstServed ? new Date().toISOString() : null,
    })
    .select()
    .single();

  if (claimErr || !claim) {
    // Two claimers can race between the status check above and this insert.
    // The partial unique indexes then reject the loser (23505): either
    // "one locked claim per listing" (FCFS) or "one claim per recipient".
    // That is a lost race, not a server fault, so answer 409 not 500.
    if (claimErr?.code === "23505") {
      const duplicateOfUser = claimErr.message?.includes("claims_listing_recipient_unique");
      return NextResponse.json(
        {
          error: duplicateOfUser
            ? "Already applied for this item"
            : "Someone else just claimed this item",
        },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Could not create claim" }, { status: 500 });
  }

  // FCFS: lock the listing immediately.
  //
  // This write must go through the service-role client: RLS only allows the
  // *donor* to update a listing, so the recipient's session would silently
  // update zero rows — leaving an FCFS item publicly claimable with a locked
  // claim on it, and every later claimer hitting the unique-index error.
  // Everything written here was already authorised above (the claim row exists
  // and belongs to this user), so no new privilege is being handed out.
  if (isFirstComeFirstServed) {
    const adminClient = createAdminClient();
    const { error: lockErr } = await adminClient
      .from("listings")
      .update({
        status: "locked",
        locked_claim_id: claim.id,
        locked_by_name: recipientName,
        locked_at: new Date().toISOString(),
      })
      .eq("id", d.listingId);

    if (lockErr) {
      return NextResponse.json({ error: "Could not lock the item" }, { status: 500 });
    }
  }

  const { data: updatedListing } = await supabase
    .from("listings")
    .select("*")
    .eq("id", d.listingId)
    .single();

  const createdClaim = mapClaim(claim);
  if (!createdClaim) {
    return NextResponse.json({ error: "Could not create claim" }, { status: 500 });
  }

  // Public listing shape: a claim response never carries the donor's phone
  // number or the handover code — those stay with the donor and admins.
  return NextResponse.json(
    { claim: createdClaim, listing: mapListing(updatedListing) },
    { status: 201 }
  );
}

