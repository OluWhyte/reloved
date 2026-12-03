import { NextResponse } from "next/server";
import { createSessionClient } from "@/lib/supabase/server";

/**
 * POST /api/auth/signout
 *
 * Clears the session cookie. Must be server-side — the browser can't
 * touch an HttpOnly cookie, that's the whole point of it.
 */
export async function POST() {
  const supabase = await createSessionClient();
  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
