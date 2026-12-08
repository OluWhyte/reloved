import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { embeddedRow } from "@/lib/mappers";

export async function GET() {
  const admin = await requireAdmin();
  if (!admin.ok) return admin.response;
  const { supabase } = admin;

  const { data, error } = await supabase
    .from("claims")
    .select(`
      id,
      listing_id,
      recipient_name,
      status,
      delivery_method,
      listings (
        title,
        donor_phone,
        guest_listings (
          donor_phone
        ),
        profiles (
          phone
        )
      )
    `)
    .in("status", ["locked", "paid", "pickup_confirmed"])
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const queue = (data ?? []).map((c) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const listing = c.listings as any;
    const donorProfile = listing?.profiles as { phone?: string } | null;
    // Guest submissions keep the phone in the quarantine table, so for a
    // promoted guest listing this embed is the only place it lives.
    const guest = embeddedRow<{ donor_phone?: string }>(listing?.guest_listings);
    const donorPhone =
      listing?.donor_phone ?? guest?.donor_phone ?? donorProfile?.phone ?? "no phone saved";

    return {
      claimId: c.id,
      listingId: c.listing_id,
      listingTitle: listing?.title ?? "Item",
      recipientName: c.recipient_name ?? "Recipient",
      deliveryMethod: c.delivery_method,
      status: c.status,
      donorPhone,
    };
  });

  return NextResponse.json({ queue });
}
