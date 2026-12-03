import { NextResponse } from "next/server";

/**
 * POST /api/delivery/quote
 *
 * Live courier quotes (Sendbox, Kwik, GIG Logistics etc.) — coming soon.
 * Will accept pickup + dropoff addresses and return real-time pricing
 * from the integrated courier partner.
 */
export async function POST() {
  return NextResponse.json(
    { error: "Courier quotes are coming soon. For now, arrange courier directly with the recipient." },
    { status: 503 }
  );
}
