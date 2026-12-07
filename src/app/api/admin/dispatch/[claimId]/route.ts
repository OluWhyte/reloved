import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";

/**
 * POST /api/admin/dispatch/:claimId
 * Marks a claim as in_transit and updates the listing status.
 * Admin-only — uses the service-role client so it can write
 * regardless of which user owns the records.
 */
export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ claimId: string }> }
) {
  const admin = await requireAdmin();
  if (!admin.ok) return admin.response;
  const { supabase } = admin;

  const { claimId } = await ctx.params;

  const { data: claim, error: claimErr } = await supabase
    .from("claims")
    .select("id, listing_id, status, recipient_name")
    .eq("id", claimId)
    .single();

  if (claimErr || !claim) {
    return NextResponse.json({ error: "Claim not found" }, { status: 404 });
  }

  if (!["locked", "paid", "pickup_confirmed"].includes(claim.status)) {
    return NextResponse.json(
      { error: `Claim is in '${claim.status}' status and cannot be dispatched` },
      { status: 400 }
    );
  }

  await supabase
    .from("claims")
    .update({ status: "in_transit" })
    .eq("id", claimId);

  await supabase
    .from("listings")
    .update({ status: "in_transit" })
    .eq("id", claim.listing_id);

  return NextResponse.json({ ok: true, claimId });
}
