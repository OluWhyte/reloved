import { NextResponse } from "next/server";
import { z } from "zod";
import { createAnonClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/auth";

const PostSchema = z.object({
  claimId: z.string().uuid({ message: "claimId must be a valid UUID" }),
  note: z.string().min(4, { message: "Note is too short" }),
  photo: z.string().optional(),
});

// Public read — impact wall is visible to everyone.
export async function GET() {
  const supabase = createAnonClient();
  const { data, error } = await supabase
    .from("thank_stories")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ stories: (data ?? []).map(mapStory) });
}

/**
 * POST /api/stories
 *
 * Rules enforced here (and mirrored in RLS):
 * 1. User must be authenticated.
 * 2. The claim must exist, be in "delivered" status, and belong to this user as recipient.
 * 3. No duplicate: one story per claim (the unique index in DB also guards this).
 */
export async function POST(req: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { user, supabase } = auth;

  const body = await req.json().catch(() => null);
  const parsed = PostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
      { status: 400 }
    );
  }

  const { claimId, note, photo } = parsed.data;

  // Validate the claim: must exist, be delivered, and belong to this user.
  const { data: claim, error: claimErr } = await supabase
    .from("claims")
    .select("id, listing_id, recipient_id, recipient_name, status, listings(title, donor_name)")
    .eq("id", claimId)
    .maybeSingle();

  if (claimErr) {
    return NextResponse.json({ error: claimErr.message }, { status: 500 });
  }
  if (!claim) {
    return NextResponse.json({ error: "Claim not found" }, { status: 404 });
  }
  if (claim.recipient_id !== user.id) {
    return NextResponse.json(
      { error: "You can only share a story for items you received" },
      { status: 403 }
    );
  }
  if (claim.status !== "delivered") {
    return NextResponse.json(
      { error: "A story can only be shared once an item has been delivered" },
      { status: 409 }
    );
  }

  // Check for existing story on this claim (belt-and-suspenders; DB unique index also covers it)
  const { data: existing } = await supabase
    .from("thank_stories")
    .select("id")
    .eq("claim_id", claimId)
    .maybeSingle();

  if (existing) {
    return NextResponse.json(
      { error: "A story has already been shared for this claim" },
      { status: 409 }
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const listing = claim.listings as any;

  const { data, error } = await supabase
    .from("thank_stories")
    .insert({
      claim_id: claimId,
      listing_id: claim.listing_id,
      listing_title: listing?.title ?? "Item",
      donor_name: listing?.donor_name ?? null,
      recipient_name: claim.recipient_name,
      recipient_id: user.id,
      note,
      photo: photo ?? null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ story: mapStory(data) }, { status: 201 });
}

function mapStory(r: Record<string, unknown>) {
  return {
    id: r.id,
    claimId: r.claim_id,
    listingId: r.listing_id,
    listingTitle: r.listing_title,
    donorName: r.donor_name ?? "Reloved donor",
    recipientName: r.recipient_name,
    note: r.note,
    photo: r.photo ?? "",
    createdAt: r.created_at,
  };
}
