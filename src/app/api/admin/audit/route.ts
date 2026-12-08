import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";

/**
 * Deleted accounts, newest first.
 *
 * The audit trail for 20250115000000: when a person is deleted their listings
 * and claims are *unlinked*, not deleted, so this table is the only remaining
 * record that the item was ever theirs. Service-role only — `account_deletions`
 * has RLS on and no policies, so this route is the single way in.
 */
export async function GET(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin.ok) return admin.response;
  const { supabase } = admin;

  const url = new URL(req.url);
  const requested = Number(url.searchParams.get("limit") ?? 50);
  const limit = Number.isFinite(requested) && requested > 0 ? Math.min(requested, 200) : 50;

  const { data, error } = await supabase
    .from("account_deletions")
    .select("id, deleted_user_id, email, name, role, listing_ids, claim_ids, story_ids, deleted_at")
    .order("deleted_at", { ascending: false })
    .limit(limit);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    deletions: (data ?? []).map((d) => ({
      id: d.id,
      userId: d.deleted_user_id,
      email: d.email ?? "",
      name: d.name ?? "",
      role: d.role ?? "user",
      // The counts are what the admin screen shows; the ids stay in the payload
      // so an item that looks orphaned can be traced back to a person.
      listingsKept: d.listing_ids?.length ?? 0,
      claimsKept: d.claim_ids?.length ?? 0,
      storiesKept: d.story_ids?.length ?? 0,
      listingIds: d.listing_ids ?? [],
      deletedAt: d.deleted_at,
    })),
  });
}
