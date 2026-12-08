import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";

export async function GET() {
  const admin = await requireAdmin();
  if (!admin.ok) return admin.response;
  const { supabase } = admin;

  const today = new Date().toISOString().split("T")[0];

  const [
    listingsRes, claimsRes, usersRes, deliveredRes, storiesRes,
    newClaimsRes, overdueRes, flaggedRes, pendingReviewRes,
    // Estimated values: sum estimated_value grouped by status
    availableValRes, claimedValRes,
  ] = await Promise.all([
    supabase.from("listings").select("id", { count: "exact", head: true }),
    supabase.from("claims").select("id", { count: "exact", head: true }),
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase.from("claims").select("id", { count: "exact", head: true }).eq("status", "delivered"),
    supabase.from("thank_stories").select("id", { count: "exact", head: true }),
    supabase.from("claims").select("id", { count: "exact", head: true }).eq("status", "locked").is("arranged_date", null),
    supabase.from("claims").select("id", { count: "exact", head: true }).lt("arranged_date", today).not("status", "in", '("delivered","in_transit")'),
    supabase.from("listings").select("id", { count: "exact", head: true }).eq("needs_review", true),
    // Guest submissions waiting in the quarantine table — these are the ones the
    // review page actually shows, so this is the number the badge must reflect.
    supabase.from("guest_listings").select("id", { count: "exact", head: true }).eq("review_status", "pending"),
    // Unclaimed: available listings
    supabase.from("listings").select("estimated_value, value_currency").eq("status", "available"),
    // Claimed: locked/in_transit/delivered listings
    supabase.from("listings").select("estimated_value, value_currency").in("status", ["locked", "in_transit", "delivered"]),
  ]);

  // Sum values by currency
  function sumByCurrency(rows: { estimated_value: number; value_currency: string }[] | null) {
    const result: Record<string, number> = {};
    for (const row of rows ?? []) {
      const c = row.value_currency ?? "NGN";
      result[c] = (result[c] ?? 0) + (row.estimated_value ?? 0);
    }
    return result;
  }

  const availableVal = sumByCurrency(availableValRes.data);
  const claimedVal   = sumByCurrency(claimedValRes.data);

  // Total = available + claimed
  const totalVal: Record<string, number> = { ...availableVal };
  for (const [c, v] of Object.entries(claimedVal)) {
    totalVal[c] = (totalVal[c] ?? 0) + v;
  }

  return NextResponse.json({
    listings:      listingsRes.count  ?? 0,
    claims:        claimsRes.count    ?? 0,
    users:         usersRes.count     ?? 0,
    delivered:     deliveredRes.count ?? 0,
    stories:       storiesRes.count   ?? 0,
    newClaims:     newClaimsRes.count ?? 0,
    overdue:       overdueRes.count   ?? 0,
    pendingReview: pendingReviewRes.count ?? 0,
    // Listings an admin manually flagged for a second look.
    flagged: flaggedRes.count ?? 0,
    // Estimated values
    totalValue:     totalVal,
    claimedValue:   claimedVal,
    availableValue: availableVal,
  });
}
