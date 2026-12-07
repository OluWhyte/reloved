import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";

export async function GET(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin.ok) return admin.response;
  const { supabase } = admin;

  const url = new URL(req.url);
  const status = url.searchParams.get("status");

  let query = supabase
    .from("claims")
    .select(`
      id,
      listing_id,
      recipient_id,
      recipient_name,
      recipient_phone,
      delivery_method,
      fee,
      status,
      is_chosen,
      arranged_date,
      admin_notes,
      created_at,
      listings (
        id,
        title,
        location,
        donor_id,
        donor_name,
        donor_phone,
        status,
        profiles (
          phone
        )
      ),
      thank_stories (
        id
      )
    `)
    .order("created_at", { ascending: false });

  if (status) query = query.eq("status", status);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const claims = (data ?? []).map((c) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const listing = c.listings as any;
    const donorProfile = listing?.profiles as { phone?: string } | null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const story = Array.isArray(c.thank_stories) && c.thank_stories.length > 0 ? (c.thank_stories[0] as any) : null;
    return {
      id: c.id,
      listingId: c.listing_id,
      listingTitle: listing?.title ?? "Item",
      listingLocation: listing?.location ?? "",
      listingStatus: listing?.status ?? "",
      donorName: listing?.donor_name ?? "",
      donorPhone: listing?.donor_phone ?? donorProfile?.phone ?? "",
      recipientId: c.recipient_id,
      recipientName: c.recipient_name,
      recipientPhone: c.recipient_phone ?? "",
      deliveryMethod: c.delivery_method,
      status: c.status,
      isChosen: c.is_chosen,
      arrangedDate: c.arranged_date ?? null,
      adminNotes: c.admin_notes ?? "",
      createdAt: c.created_at,
      storyId: story?.id ?? null,
    };
  });

  return NextResponse.json({ claims });
}
