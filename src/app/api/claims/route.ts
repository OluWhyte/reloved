import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";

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
  let query = supabase
    .from("claims")
    .select("*")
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
  return NextResponse.json({ claims: (data ?? []).map(mapClaim) });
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
    return NextResponse.json({ error: "Could not create claim" }, { status: 500 });
  }

  // FCFS: lock the listing immediately.
  if (isFirstComeFirstServed) {
    await supabase
      .from("listings")
      .update({
        status: "locked",
        locked_claim_id: claim.id,
        locked_by_name: recipientName,
        locked_at: new Date().toISOString(),
      })
      .eq("id", d.listingId);
  }

  const { data: updatedListing } = await supabase
    .from("listings")
    .select("*")
    .eq("id", d.listingId)
    .single();

  return NextResponse.json(
    { claim: mapClaim(claim), listing: mapListing(updatedListing) },
    { status: 201 }
  );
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
