import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-auth";

const UpdateSchema = z.object({
  /**
   * `null` clears the arranged date — the claims screen sends exactly that when
   * the admin empties the date input, so it has to be a valid payload. An
   * absent key means "leave it alone".
   */
  arrangedDate: z.union([z.string(), z.null()]).optional(),
  adminNotes: z.string().optional(),
  releaseBack: z.boolean().optional(),
  markDelivered: z.boolean().optional(),
});

/**
 * PATCH /api/admin/claims/:id
 * Admin-only actions:
 * - Set arranged date
 * - Update admin notes
 * - Release back to available (only while a handover is still in progress)
 * - Mark delivered (only for a claim the donor/admin has actually chosen)
 */

/** States in which a handover is still open, so it can be completed or undone. */
const IN_PROGRESS = ["locked", "paid", "pickup_confirmed", "in_transit"];
export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> }
) {
  const admin = await requireAdmin();
  if (!admin.ok) return admin.response;
  const { supabase } = admin;

  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const parsed = UpdateSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { arrangedDate, adminNotes, releaseBack, markDelivered } = parsed.data;

  // Every branch below needs the claim's current state: an admin action must not
  // fire in a state it makes no sense in (marking an unchosen applicant as
  // delivered, or re-opening an item that was already handed over).
  const { data: claim, error: claimErr } = await supabase
    .from("claims")
    .select("id, listing_id, status, listings(donor_id)")
    .eq("id", id)
    .single();

  if (claimErr || !claim) {
    return NextResponse.json({ error: "Claim not found" }, { status: 404 });
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const donorId = (claim.listings as any)?.donor_id ?? null;

  // If marking as delivered
  if (markDelivered) {
    // Repeat press: the handover is already closed, so report success without
    // touching the item or the donor's points a second time.
    if (["delivered", "story_shared"].includes(claim.status)) {
      return NextResponse.json({ ok: true, message: "Already marked as delivered" });
    }
    // Only a claim that was actually chosen (locked onward) can be delivered.
    // A `pending` applicant has not been picked, so completing it would invent a
    // handover — and would leave the item closed to everyone else.
    if (!IN_PROGRESS.includes(claim.status)) {
      return NextResponse.json(
        { error: `A '${claim.status}' claim has not been chosen yet — pick a recipient first` },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    // Conditional update: only the request that actually moves the claim out of
    // an in-progress state stamps the listing and awards the point.
    const { data: moved, error: deliveredErr } = await supabase
      .from("claims")
      .update({ status: "delivered", delivered_at: now })
      .eq("id", id)
      .in("status", IN_PROGRESS)
      .select("id");

    if (deliveredErr) {
      return NextResponse.json({ error: deliveredErr.message }, { status: 500 });
    }
    if (!moved || moved.length === 0) {
      return NextResponse.json({ ok: true, message: "Already marked as delivered" });
    }

    // Also stamp the listing
    await supabase
      .from("listings")
      .update({ status: "delivered", delivered_at: now })
      .eq("id", claim.listing_id);

    // A confirmed handover is worth the same Reloved Point no matter which of
    // the three parties closed it. Guests have no donor profile to credit.
    if (donorId) {
      await supabase.rpc("increment_karma", { user_id: donorId });
    }

    return NextResponse.json({ ok: true, message: "Marked as delivered" });
  }

  // If releasing back — unlock the listing and set claim to cancelled
  if (releaseBack) {
    // Already released (or never locked in the first place): a second press is a
    // no-op, not an error — admins double-click, and nothing has to happen twice.
    if (claim.status === "pending") {
      return NextResponse.json({ ok: true, message: "Item is already available" });
    }
    // Once an item is delivered the handover is finished; releasing it back
    // would put a donated item back on the shelf and undo the donor's point.
    if (!IN_PROGRESS.includes(claim.status)) {
      return NextResponse.json(
        { error: `A '${claim.status}' claim cannot be released back` },
        { status: 409 }
      );
    }

    // Update claim status to a cancelled/released state
    await supabase
      .from("claims")
      .update({ status: "pending", is_chosen: false, released_at: new Date().toISOString() })
      .eq("id", id);

    await supabase
      .from("listings")
      .update({
        status: "available",
        locked_claim_id: null,
        locked_by_name: null,
        locked_at: null,
      })
      .eq("id", claim.listing_id);

    return NextResponse.json({ ok: true, message: "Item released back to available" });
  }

  // Otherwise update coordination fields
  const updates: Record<string, unknown> = {};
  if (arrangedDate !== undefined) updates.arranged_date = arrangedDate || null;
  if (adminNotes !== undefined) updates.admin_notes = adminNotes;

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "No updates provided" }, { status: 400 });
  }

  const { error } = await supabase.from("claims").update(updates).eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
