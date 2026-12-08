import { NextResponse } from "next/server";
import { createSessionClient } from "@/lib/supabase/server";
import { mapListing, OWNER_LISTING_COLUMNS, PUBLIC_LISTING_COLUMNS } from "@/lib/mappers";

// Public read — any visitor can view an individual listing.
//
// The session is read only to work out *who* is asking: the donor of the
// listing sees their own contact details and handover code, everybody else
// gets the public shape (no phone, no email, no delivery code).
//
// Two reads, on purpose: an anonymous visitor is the `anon` role and the
// database revokes the sensitive columns from `anon`, so a `select *` would
// fail for them. The safe columns are read first; contact details and the
// handover code are fetched in a second query only the owner can satisfy.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const supabase = await createSessionClient();

  const { data: { user } } = await supabase.auth.getUser();

  const { data, error } = await supabase
    .from("listings")
    .select(PUBLIC_LISTING_COLUMNS)
    .eq("id", id)
    .single();

  if (error || !data) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const isOwner = !!user && data.donor_id === user.id;

  // A listing still in admin review does not exist as far as the public is
  // concerned: nobody can claim what a moderator has not approved yet. Guest
  // donors have no session, so they see their confirmation from the POST
  // response, not from here.
  if (data.needs_review === true && !isOwner) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  let row: Record<string, unknown> = data;
  if (isOwner) {
    const { data: secrets } = await supabase
      .from("listings")
      .select(OWNER_LISTING_COLUMNS)
      .eq("id", id)
      .single();
    if (secrets) row = { ...row, ...secrets };
  }

  return NextResponse.json({ item: mapListing(row, isOwner ? "owner" : "public") });
}
