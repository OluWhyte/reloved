import { NextResponse } from "next/server";
import { z } from "zod";
import { createSessionClient } from "@/lib/supabase/server";

const Schema = z.object({
  email: z.string().email(),
  token: z.string().min(4).max(10),
});

/**
 * POST /api/auth/verify-otp
 *
 * Verifies the email OTP code from the signup confirmation email.
 * On success the session is written into the HttpOnly cookie and
 * the user is signed in immediately.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Enter the code from your email" }, { status: 400 });
  }

  const { email, token } = parsed.data;
  const supabase = await createSessionClient();

  const { data, error } = await supabase.auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token: token.trim(),
    type: "signup",
  });

  if (error || !data.session || !data.user) {
    return NextResponse.json(
      { error: "That code is invalid or expired. Request a new one." },
      { status: 401 }
    );
  }

  // Ensure the profile row exists — this is the normal signup path
  // (no session existed when the user registered).
  await supabase.from("profiles").upsert({
    id: data.user.id,
    name: data.user.user_metadata?.name ?? "User",
    phone: data.user.user_metadata?.phone ?? null,
    karma_points: 0,
  }, {
    ignoreDuplicates: true,
    onConflict: "id",
  });

  const { data: profile } = await supabase
    .from("profiles")
    .select("name, phone, karma_points")
    .eq("id", data.user.id)
    .single();

  return NextResponse.json({
    user: {
      id: data.user.id,
      name: profile?.name ?? data.user.user_metadata?.name ?? "User",
      email: data.user.email,
      phone: profile?.phone ?? null,
      karmaPoints: profile?.karma_points ?? 0,
      createdAt: data.user.created_at,
    },
  });
}
