import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";

export async function GET() {
  const admin = await requireAdmin();
  if (!admin.ok) return admin.response;
  const { supabase } = admin;

  const today = new Date().toISOString().split("T")[0];

  const [
    listingsRes, claimsRes, usersRes, deliveredRes, storiesRes,
    newClaimsRes, overdueRes,
    // Two sources of "not approved yet": rows flagged in place on `listings`
    // (pre-quarantine guest intake, or an admin take-down) and submissions
    // waiting in `guest_listings`. The badge must equal what /admin/review
    // shows, and that page lists both.
    flaggedRes, pendingReviewRes,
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
    // Guest submissions waiting in the quarantine table.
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

  const flagged = flaggedRes.count ?? 0;
  const guestPending = pendingReviewRes.count ?? 0;

  return NextResponse.json({
    listings:      listingsRes.count  ?? 0,
    claims:        claimsRes.count    ?? 0,
    users:         usersRes.count     ?? 0,
    delivered:     deliveredRes.count ?? 0,
    stories:       storiesRes.count   ?? 0,
    newClaims:     newClaimsRes.count ?? 0,
    overdue:       overdueRes.count   ?? 0,
    // The badge must equal what /admin/review shows, and that page lists both
    // quarantine-table submissions and listings flagged in place — a guest row
    // stranded in `listings` by an older deploy is still awaiting review.
    pendingReview: guestPending + flagged,
    /** Quarantined listings only (pre-quarantine intake, or an admin take-down). */
    flagged,
    /** Submissions sitting in the guest_listings quarantine table. */
    guestPending,
    // Estimated values
    totalValue:     totalVal,
    claimedValue:   claimedVal,
    availableValue: availableVal,
  });
}
