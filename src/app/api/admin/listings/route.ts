import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";

export async function GET(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin.ok) return admin.response;
  const { supabase } = admin;

  const { data, error } = await supabase
    .from("listings")
    .select("id, title, donor_name, category, status, needs_review, estimated_value, value_currency, created_at")
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    listings: (data ?? []).map((l) => ({
      id: l.id,
      title: l.title,
      donorName: l.donor_name,
      category: l.category,
      status: l.status,
      needsReview: l.needs_review,
      estimatedValue: l.estimated_value,
      valueCurrency: l.value_currency,
      createdAt: l.created_at,
    })),
  });
}
