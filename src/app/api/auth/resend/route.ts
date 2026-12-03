import { NextResponse } from "next/server";
import { z } from "zod";
import { createSessionClient } from "@/lib/supabase/server";

const Schema = z.object({ email: z.string().email() });

/**
 * POST /api/auth/resend
 *
 * Re-sends the signup confirmation OTP email.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Email required" }, { status: 400 });
  }

  const supabase = await createSessionClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: parsed.data.email.trim().toLowerCase(),
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 429 });
  }

  return NextResponse.json({ ok: true });
}
