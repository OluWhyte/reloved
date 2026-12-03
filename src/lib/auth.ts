/**
 * Server-side auth helpers for API routes.
 *
 * Every protected route calls requireAuth() which:
 *   1. Reads the Supabase session cookie (HttpOnly — the browser
 *      sends it automatically, JavaScript can never read it)
 *   2. Validates it and silently refreshes if near expiry
 *      (@supabase/ssr handles this inside auth.getUser())
 *   3. Returns the authenticated user + a session-scoped Supabase client
 *
 * The session-scoped client carries the user's identity on every query
 * so RLS applies at the database level as a second enforcement layer.
 */

import { NextResponse } from "next/server";
import { createSessionClient } from "@/lib/supabase/server";

export interface AuthedUser {
  id: string;
  email: string;
  // user_metadata contains name/phone set during signup
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  user_metadata: Record<string, any>;
}

export type AuthResult =
  | { ok: true; user: AuthedUser; supabase: Awaited<ReturnType<typeof createSessionClient>> }
  | { ok: false; response: NextResponse };

/**
 * Require a valid authenticated user. Returns the user and a
 * session-scoped Supabase client on success, or a 401 response on failure.
 *
 * If the access token inside the cookie has expired, @supabase/ssr
 * uses the refresh token to renew it and writes the new cookie back
 * onto the response — the user stays signed in without noticing.
 *
 * Usage:
 *   const auth = await requireAuth();
 *   if (!auth.ok) return auth.response;
 *   const { user, supabase } = auth;
 */
export async function requireAuth(): Promise<AuthResult> {
  const supabase = await createSessionClient();

  // getUser() hits Supabase Auth, verifies the JWT, and refreshes
  // the session if needed (cookie is updated transparently).
  const { data: { user }, error } = await supabase.auth.getUser();

  if (error || !user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    };
  }

  return {
    ok: true,
    user: {
      id: user.id,
      email: user.email!,
      user_metadata: user.user_metadata ?? {},
    },
    supabase,
  };
}
