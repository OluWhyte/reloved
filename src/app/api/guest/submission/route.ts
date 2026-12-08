import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import type { GuestSubmissionStatus } from "@/lib/types";

/**
 * GET /api/guest/submission?code=482913
 *
 * The guest's own way back in. Guests have no account, so the 6-digit code on
 * their success screen is the only handle they hold — it is what an admin can
 * match them against, and what lets a guest come back weeks later to see what
 * happened to the item they gave away.
 *
 * Deliberately minimal: the code proves you submitted *something*, so the
 * response is the public-facing outcome only — status, dates and the live
 * listing id. No donor name, phone or email, so a guessed code leaks nothing
 * about the person who donated.
 *
 * Throttled per IP: 6 digits is a 1-in-a-million guess, which only stays true
 * if guessing is expensive.
 */

const CODE_RE = /^\d{6}$/;

export async function GET(req: NextRequest) {
  const ip = clientIp(req);
  const limit = rateLimit(`guest-lookup:${ip}`, 10, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many lookups. Please try again in a few minutes." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } }
    );
  }

  const code = (req.nextUrl.searchParams.get("code") ?? "").replace(/\s+/g, "");
  if (!CODE_RE.test(code)) {
    return NextResponse.json({ error: "Enter the 6-digit code from your screen." }, { status: 400 });
  }

  const { data, error } = await createAdminClient()
    .from("guest_listings")
    .select("delivery_code, title, category, location, review_status, created_at, reviewed_at, promoted_listing_id")
    .eq("delivery_code", code)
    .order("created_at", { ascending: false })
    .limit(1);

  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") {
      return NextResponse.json(
        {
          error:
            "Submission lookup is temporarily unavailable. Please call us instead.",
        },
        { status: 503 }
      );
    }
    console.error("[guest/submission] Supabase error:", JSON.stringify(error));
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const row = data?.[0];
  if (!row) {
    return NextResponse.json({ error: "We have no submission with that code." }, { status: 404 });
  }

  const status: GuestSubmissionStatus["status"] =
    row.review_status === "promoted" ? "live" : row.review_status === "rejected" ? "rejected" : "pending";

  const submission: GuestSubmissionStatus = {
    code: row.delivery_code,
    title: row.title,
    category: row.category,
    location: row.location,
    status,
    submittedAt: row.created_at,
    reviewedAt: row.reviewed_at,
    listingId: row.promoted_listing_id,
  };

  return NextResponse.json({ submission });
}
