import { NextResponse } from "next/server";

/**
 * This endpoint is no longer used.
 * Admin auth now uses Supabase session cookies + profiles.role = 'admin'.
 */
export async function GET() {
  return NextResponse.json({ error: "Not found" }, { status: 404 });
}

export async function POST() {
  return NextResponse.json({ error: "Not found" }, { status: 404 });
}
