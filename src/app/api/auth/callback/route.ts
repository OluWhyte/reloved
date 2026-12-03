import { NextRequest, NextResponse } from "next/server";
import { createRedirectClient } from "@/lib/supabase/server";

/**
 * GET /api/auth/callback
 *
 * Supabase redirects here after email verification with a `code` param.
 * We exchange the code for a session, which writes it into an HttpOnly
 * cookie bound to this redirect response, then send the user straight
 * to the dashboard. No token ever appears in a URL or page.
 */
export async function GET(req: NextRequest) {
  const { searchParams, origin } = new URL(req.url);
  const code = searchParams.get("code");

  if (!code) {
    return NextResponse.redirect(`${origin}/verify?error=missing_code`);
  }

  const res = NextResponse.redirect(`${origin}/dashboard`);
  const supabase = createRedirectClient(req, res);

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.session) {
    // Code already used or expired — send them to sign in with a clear message.
    return NextResponse.redirect(`${origin}/signin?notice=verified`);
  }

  // Ensure the profile row exists. This is the guaranteed path for users
  // who signed up with email confirmation enabled.
  // ignoreDuplicates: true — only INSERT, never overwrite existing data.
  await supabase.from("profiles").upsert({
    id: data.user.id,
    name: data.user.user_metadata?.name ?? "User",
    phone: data.user.user_metadata?.phone ?? null,
    karma_points: 0,
  }, {
    ignoreDuplicates: true,
    onConflict: "id",
  });

  // The session cookie is already set on `res` by the redirect client.
  return res;
}
