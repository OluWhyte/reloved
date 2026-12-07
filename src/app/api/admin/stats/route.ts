import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";

export async function GET(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin.ok) return admin.response;
  const { supabase } = admin;

  const today = new Date().toISOString().split("T")[0];

  const [listingsRes, claimsRes, usersRes, deliveredRes, storiesRes, newClaimsRes, overdueRes, reviewRes] =
    await Promise.all([
      supabase.from("listings").select("id", { count: "exact", head: true }),
      supabase.from("claims").select("id", { count: "exact", head: true }),
      supabase.from("profiles").select("id", { count: "exact", head: true }),
      supabase.from("claims").select("id", { count: "exact", head: true }).eq("status", "delivered"),
      supabase.from("thank_stories").select("id", { count: "exact", head: true }),
      supabase.from("claims").select("id", { count: "exact", head: true }).eq("status", "locked").is("arranged_date", null),
      supabase.from("claims").select("id", { count: "exact", head: true }).lt("arranged_date", today).not("status", "in", '("delivered","in_transit")'),
      supabase.from("listings").select("id", { count: "exact", head: true }).eq("needs_review", true),
    ]);

  return NextResponse.json({
    listings:      listingsRes.count  ?? 0,
    claims:        claimsRes.count    ?? 0,
    users:         usersRes.count     ?? 0,
    delivered:     deliveredRes.count ?? 0,
    stories:       storiesRes.count   ?? 0,
    newClaims:     newClaimsRes.count ?? 0,
    overdue:       overdueRes.count   ?? 0,
    pendingReview: reviewRes.count    ?? 0,
  });
}
