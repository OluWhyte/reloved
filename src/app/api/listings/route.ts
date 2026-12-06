import { NextResponse } from "next/server";
import { z } from "zod";
import { createAnonClient, createAdminClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/auth";
import { makeDeliveryCode } from "@/lib/delivery";
import { CATEGORIES } from "@/lib/types";

const Schema = z
  .object({
    donorName: z.string().min(1),
    donorPhone: z.string().min(7).optional(),
    donorEmail: z.string().email().optional(),
    title: z.string().min(4),
    description: z.string().optional(),
    category: z.enum(CATEGORIES as unknown as [string, ...string[]]),
    condition: z.enum(["Like New", "Good", "Fair", "Poor"]),
    location: z.string().min(2),
    originStory: z.string().optional(),
    photos: z.array(z.string()).min(1, { message: "At least one photo is required" }),
    estimatedValue: z.number().positive(),
    valueCurrency: z.enum(["NGN", "USD", "GBP", "EUR", "GHS", "KES", "ZAR"]),
    selectionMethod: z.enum(["fcfs", "manual"]),
  });

export async function GET(req: Request) {
  // Public endpoint — available listings readable by anyone.
  // Authenticated donors can pass ?mine=true to see all their own listings.
  const url = new URL(req.url);
  const mine = url.searchParams.get("mine") === "true";

  if (mine) {
    const auth = await requireAuth();
    if (!auth.ok) return auth.response;
    const { user, supabase } = auth;

    const { data, error } = await supabase
      .from("listings")
      .select("*")
      .eq("donor_id", user.id)
      .order("created_at", { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ items: (data ?? []).map(mapListing) });
  }

  // Public read — available listings only.
  const supabase = createAnonClient();
  const q = url.searchParams.get("q")?.toLowerCase() ?? "";
  const cat = url.searchParams.get("category") ?? "All";

  let query = supabase
    .from("listings")
    .select("*")
    .eq("status", "available")
    .order("created_at", { ascending: false });

  if (cat !== "All") query = query.eq("category", cat);
  if (q) query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%,location.ilike.%${q}%`);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ items: (data ?? []).map(mapListing) });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid listing payload" }, { status: 400 });
  }

  const d = parsed.data;

  // Try to get the authenticated user — guests are allowed too.
  const auth = await requireAuth();
  const isGuest = !auth.ok;

  // Guests must provide contact details
  if (isGuest) {
    if (!d.donorPhone || d.donorPhone.trim().length < 7) {
      return NextResponse.json({ error: "Phone number is required for guest listings" }, { status: 400 });
    }
  }

  // Use user-scoped client for authenticated users, admin client for guests
  // (guests have no session, so the admin client handles the insert on their behalf
  // after the API has validated their contact details)
  const supabase = isGuest ? createAdminClient() : auth.supabase;
  const donorId = isGuest ? null : auth.user.id;

  // For authenticated users, ensure profile row exists
  if (!isGuest) {
    await supabase.from("profiles").upsert({
      id: auth.user.id,
      name: d.donorName,
      phone: d.donorPhone ?? null,
      karma_points: 0,
    }, { onConflict: "id", ignoreDuplicates: true });
  }

  const { data, error } = await supabase
    .from("listings")
    .insert({
      donor_id: donorId,
      donor_name: d.donorName,
      donor_phone: d.donorPhone ?? null,
      donor_email: d.donorEmail ?? null,
      title: d.title,
      description: d.description ?? null,
      category: d.category,
      condition: d.condition,
      location: d.location,
      origin_story: d.originStory ?? null,
      photos: d.photos,
      estimated_value: d.estimatedValue,
      value_currency: d.valueCurrency,
      selection_method: isGuest ? "fcfs" : d.selectionMethod, // guests locked to fcfs
      status: "available",
      needs_review: isGuest, // guest listings flagged for admin review
      delivery_code: makeDeliveryCode(),
    })
    .select()
    .single();

  if (error) {
    console.error("[listings POST] Supabase error:", JSON.stringify(error));
    return NextResponse.json({ error: error.message, code: error.code }, { status: 500 });
  }
  return NextResponse.json({ item: mapListing(data) }, { status: 201 });
}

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
