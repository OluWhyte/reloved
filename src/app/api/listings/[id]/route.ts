import { NextResponse } from "next/server";
import { createAnonClient } from "@/lib/supabase/server";

function mapListing(r: Record<string, unknown>) {
  return {
    id: r.id,
    donorId: r.donor_id,
    donorName: r.donor_name,
    donorPhone: r.donor_phone,
    donorEmail: r.donor_email,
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

// Public read — any visitor can view an individual listing.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const supabase = createAnonClient();
  const { data, error } = await supabase
    .from("listings")
    .select("*")
    .eq("id", id)
    .single();
  if (error || !data) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ item: mapListing(data) });
}
