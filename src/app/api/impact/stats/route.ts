import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";

/**
 * GET /api/impact/stats
 *
 * Public endpoint: returns aggregate impact statistics.
 * - itemsDelivered: count of claims with status = "delivered"
 * - valueByChannel: sum of estimated_value grouped by value_currency for delivered claims
 * - storiesShared: count of thank_stories records
 */
// Service-role client, on purpose. Counting delivered claims used to require
// an RLS policy that let `anon` read delivered claim rows — which also handed
// the anon key the recipient name, phone number and admin notes. This route
// returns aggregates only, so it can do that work server-side instead, and the
// database no longer has to expose claim rows to anonymous callers at all.
export async function GET() {
  const supabase = createAdminClient();

  try {
    // Count delivered claims
    const { data: deliveredData, error: deliveredErr } = await supabase
      .from("claims")
      .select("id")
      .eq("status", "delivered");

    if (deliveredErr) throw deliveredErr;
    const deliveredCount = deliveredData?.length ?? 0;

    // Fetch delivered claims with listing data to sum value by currency
    const { data: deliveredClaims, error: claimsErr } = await supabase
      .from("claims")
      .select("listing_id, listings(estimated_value, value_currency)")
      .eq("status", "delivered");

    if (claimsErr) throw claimsErr;

    const valueByChannel: Record<string, number> = {};
    (deliveredClaims ?? []).forEach((c) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const listing = c.listings as any;
      if (!listing || !listing.estimated_value) return;
      const currency = listing.value_currency ?? "NGN";
      valueByChannel[currency] = (valueByChannel[currency] ?? 0) + listing.estimated_value;
    });

    // Count shared stories
    const { data: storiesData, error: storiesErr } = await supabase
      .from("thank_stories")
      .select("id");

    if (storiesErr) throw storiesErr;
    const storiesCount = storiesData?.length ?? 0;

    return NextResponse.json({
      itemsDelivered: deliveredCount ?? 0,
      valueByChannel,
      storiesShared: storiesCount ?? 0,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
