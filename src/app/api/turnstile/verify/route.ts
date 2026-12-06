import { NextResponse } from "next/server";

/**
 * POST /api/turnstile/verify
 *
 * Verifies a Cloudflare Turnstile token server-side.
 * Called before listing submission to confirm the user is human.
 */
export async function POST(req: Request) {
  const { token } = await req.json().catch(() => ({}));

  if (!token) {
    return NextResponse.json({ success: false, error: "Missing token" }, { status: 400 });
  }

  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    return NextResponse.json({ success: false, error: "Turnstile not configured" }, { status: 500 });
  }

  const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ secret, response: token }),
  });

  const data = await res.json() as { success: boolean; "error-codes"?: string[] };

  if (!data.success) {
    return NextResponse.json(
      { success: false, error: "Bot check failed. Please try again." },
      { status: 403 }
    );
  }

  return NextResponse.json({ success: true });
}
