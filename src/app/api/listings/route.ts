import { NextResponse } from "next/server";
import { z } from "zod";
import { createAnonClient, createAdminClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/auth";
import { makeDeliveryCode } from "@/lib/delivery";
import { CATEGORIES, type Listing } from "@/lib/types";
import { mapListing, PUBLIC_LISTING_COLUMNS } from "@/lib/mappers";
import { verifyTurnstile } from "@/lib/turnstile";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { PUBLIC_PHOTO_PREFIX, STAGED_PREFIX } from "@/lib/storage";

/**
 * Photos must be files the browser uploaded through /api/listings/upload.
 * Which form that takes depends on the caller:
 *
 *   signed-in donors → a public URL in our `listings` bucket
 *   guests           → a staged ref into the private `guest-uploads` bucket
 *                      (`guest-uploads/guest/...`), because an unapproved guest
 *                      photo has no public URL at all
 *
 * Anything else is a hotlink to third-party content we don't control (and can't
 * moderate). The two forms are not interchangeable: a guest cannot submit
 * public URLs, and a donor cannot submit refs they don't own.
 */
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
    photos: z
      .array(z.string())
      .min(1, { message: "At least one photo is required" })
      .max(5, { message: "Maximum 5 photos allowed" }),
    estimatedValue: z.number().positive(),
    valueCurrency: z.enum(["NGN", "USD", "GBP", "EUR", "GHS", "KES", "ZAR"]),
    selectionMethod: z.enum(["fcfs", "manual"]),
    /** Cloudflare Turnstile token — required for guest (no-account) listings. */
    turnstileToken: z.string().optional(),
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
    // Owner view — the donor sees their own contact details and handover codes.
    return NextResponse.json({
      items: (data ?? []).map((r) => mapListing(r, "owner")).filter((l): l is Listing => l !== null),
    });
  }

  // Public read — available listings only.
  const supabase = createAnonClient();
  const q = url.searchParams.get("q")?.toLowerCase() ?? "";
  const cat = url.searchParams.get("category") ?? "All";

  // Guest listings are inserted as `available` + `needs_review` — they only go
  // live once an admin approves them in /admin/review.
  // Explicit column list, not `*`: the database revokes the sensitive columns
  // (donor_phone, donor_email, delivery_code) from `anon`, so `select *` here
  // would fail for a visitor. See PUBLIC_LISTING_COLUMNS in lib/mappers.ts.
  let query = supabase
    .from("listings")
    .select(PUBLIC_LISTING_COLUMNS)
    .eq("status", "available")
    .eq("needs_review", false)
    .order("created_at", { ascending: false });

  if (cat !== "All") query = query.eq("category", cat);
  if (q) query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%,location.ilike.%${q}%`);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Public read — available listings only, and never with donor contact
  // details or handover codes (see src/lib/mappers.ts).
  return NextResponse.json({
    items: (data ?? []).map((r) => mapListing(r)).filter((l): l is Listing => l !== null),
  });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid listing payload" }, { status: 400 });
  }

  const d = parsed.data;
  const ip = clientIp(req);

  // Try to get the authenticated user — guests are allowed too.
  const auth = await requireAuth();
  const isGuest = !auth.ok;

  // Photos must come from our own storage, in the form that matches the caller:
  // public listings URLs for a signed-in donor, private staging refs for a
  // guest. A guest can never hand us a public URL (nothing of theirs is public
  // yet), and a donor can never hand us a staged ref.
  const photoPrefix = isGuest ? STAGED_PREFIX : PUBLIC_PHOTO_PREFIX;
  if (!d.photos.every((p) => p.startsWith(photoPrefix))) {
    return NextResponse.json({ error: "Photos must be uploaded through Reloved" }, { status: 400 });
  }

  // ── Guest gate ──────────────────────────────────────────────────────────────
  // Guests have no session, so their submission is written through the
  // service-role client. That is a privileged write on behalf of an anonymous
  // caller, so it is gated twice: a per-IP throttle and a server-side Turnstile
  // verification that fails closed in production (see src/lib/turnstile.ts).
  let guestPhone = "";
  if (isGuest) {
    guestPhone = d.donorPhone?.trim() ?? "";
    if (guestPhone.length < 7) {
      return NextResponse.json({ error: "Phone number is required for guest listings" }, { status: 400 });
    }

    const limit = rateLimit(`guest-listing:${ip}`, 3, 60 * 60 * 1000);
    if (!limit.ok) {
      return NextResponse.json(
        {
          error:
            "Too many guest listings from this network. Please try again later, or create a free account to keep listing.",
        },
        { status: 429, headers: { "Retry-After": String(limit.retryAfter) } }
      );
    }

    const human = await verifyTurnstile(d.turnstileToken, ip);
    if (!human.ok) {
      return NextResponse.json({ error: human.error }, { status: human.status });
    }
  }

  // ── Signed-in donor: insert straight into listings, under RLS ───────────────
  if (!isGuest) {
    const supabase = auth.supabase;

    // Ensure the profile row exists (listings.donor_id references it).
    await supabase.from("profiles").upsert({
      id: auth.user.id,
      name: d.donorName,
      phone: d.donorPhone ?? null,
      karma_points: 0,
    }, { onConflict: "id", ignoreDuplicates: true });

    const { data, error } = await supabase
      .from("listings")
      .insert({
        donor_id: auth.user.id,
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
        selection_method: d.selectionMethod,
        status: "available",
        needs_review: false, // accountable, signed-in donors go live immediately
        delivery_code: makeDeliveryCode(),
      })
      .select()
      .single();

    if (error) {
      console.error("[listings POST] Supabase error:", JSON.stringify(error));
      return NextResponse.json({ error: error.message, code: error.code }, { status: 500 });
    }
    // The creator is the one caller allowed to see the handover code once.
    return NextResponse.json({ item: mapListing(data, "owner") }, { status: 201 });
  }

  // ── Guest: write to the quarantine table, never to public.listings ──────────
  // guest_listings is service-role only (RLS on, no policies, revoked from
  // anon/authenticated). Nothing here is reachable from outside, so there is no
  // window in which an unmoderated submission — or the donor's phone number —
  // can be read by the public. An admin approves it via /api/admin/review,
  // which calls promote_guest_listing() and creates the listings row.
  const { data: guest, error } = await createAdminClient()
    .from("guest_listings")
    .insert({
      donor_name: d.donorName,
      donor_phone: guestPhone,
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
      selection_method: "fcfs", // guests are locked to first-come-first-served
      submitted_ip: ip,
      submitted_agent: req.headers.get("user-agent")?.slice(0, 300) ?? null,
    })
    .select()
    .single();

  if (error) {
    // The quarantine table is missing: PGRST205 from PostgREST ("not in the
    // schema cache"), 42P01 straight from Postgres. Fail loudly rather than
    // silently writing guest rows into public.listings.
    if (error.code === "PGRST205" || error.code === "42P01") {
      console.error(
        "[listings POST] guest_listings is missing — apply supabase/migrations/20250112000000_guest_listing_quarantine.sql"
      );
      return NextResponse.json(
        { error: "Guest listing intake is temporarily unavailable. Please create a free account to list right now." },
        { status: 503 }
      );
    }
    console.error("[listings POST] Supabase error:", JSON.stringify(error));
    return NextResponse.json({ error: error.message, code: error.code }, { status: 500 });
  }

  // Same response shape as a live listing so the client needs no special case.
  // The status/needsReview overrides are not stored anywhere: the row is
  // `pending` in guest_listings and only becomes an `available` listing if an
  // admin approves it. The provenance code is shown to the guest once and kept
  // in guest_listings so they can prove the item is theirs later.
  return NextResponse.json(
    { item: mapListing({ ...guest, status: "available", needs_review: true }, "owner") },
    { status: 201 }
  );
}
