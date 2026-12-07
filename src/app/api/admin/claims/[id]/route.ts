import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin-auth";

const UpdateSchema = z.object({
  arrangedDate: z.string().optional(),
  adminNotes: z.string().optional(),
  releaseBack: z.boolean().optional(),
  markDelivered: z.boolean().optional(),
});

/**
 * PATCH /api/admin/claims/:id
 * Admin-only actions:
 * - Set arranged date
 * - Update admin notes
 * - Release back to available
 */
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

  // If marking as delivered
  if (markDelivered) {
    const now = new Date().toISOString();
    const { error: deliveredErr } = await supabase
      .from("claims")
      .update({ status: "delivered", delivered_at: now })
      .eq("id", id);

    if (deliveredErr) {
      return NextResponse.json({ error: deliveredErr.message }, { status: 500 });
    }

    // Also stamp the listing
    const { data: cl } = await supabase.from("claims").select("listing_id").eq("id", id).single();
    if (cl) {
      await supabase.from("listings").update({ status: "delivered", delivered_at: now }).eq("id", cl.listing_id);
    }

    return NextResponse.json({ ok: true, message: "Marked as delivered" });
  }

  // If releasing back — unlock the listing and set claim to cancelled
  if (releaseBack) {
    const { data: claim } = await supabase
      .from("claims")
      .select("listing_id, status")
      .eq("id", id)
      .single();

    if (!claim) {
      return NextResponse.json({ error: "Claim not found" }, { status: 404 });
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
