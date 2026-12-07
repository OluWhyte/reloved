import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";

/**
 * GET /api/admin/review
 * Returns all listings pending admin review (guest listings, needs_review = true).
 *
 * PATCH /api/admin/review
 * Approve (needs_review = false) or remove (delete) a listing.
 */
export async function GET(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin.ok) return admin.response;
  const { supabase } = admin;

  const { data, error } = await supabase
    .from("listings")
    .select("id, title, donor_name, donor_phone, donor_email, category, location, condition, estimated_value, value_currency, photos, created_at")
    .eq("needs_review", true)
    .order("created_at", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    listings: (data ?? []).map((l) => ({
      id: l.id,
      title: l.title,
      donorName: l.donor_name,
      donorPhone: l.donor_phone ?? "",
      donorEmail: l.donor_email ?? "",
      category: l.category,
      location: l.location,
      condition: l.condition,
      estimatedValue: l.estimated_value,
      valueCurrency: l.value_currency,
      photos: l.photos ?? [],
      createdAt: l.created_at,
    })),
  });
}

export async function PATCH(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin.ok) return admin.response;
  const { supabase } = admin;

  const body = await req.json().catch(() => ({}));
  const { id, action } = body as { id: string; action: "approve" | "remove" };

  if (!id || !["approve", "remove"].includes(action)) {
    return NextResponse.json({ error: "id and action (approve|remove) required" }, { status: 400 });
  }

  if (action === "approve") {
    const { error } = await supabase
      .from("listings")
      .update({ needs_review: false })
      .eq("id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, message: "Listing approved" });
  }

  // remove — delete the listing entirely
  const { error } = await supabase.from("listings").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, message: "Listing removed" });
}
