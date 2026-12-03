import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { type NextRequest, NextResponse } from "next/server";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
// Server-side only — the browser never talks to Supabase directly
// (cookie auth, all data via our API), so this stays a private secret.
const ANON_KEY = process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

/**
 * Session client — cookie-backed, server-side.
 *
 * Reads the Supabase session from the request's cookies. In Route
 * Handlers, cookie writes (e.g. refreshed tokens) are applied to the
 * outgoing response automatically by Next.js.
 *
 * This is the Twitter-style pattern: the browser holds an HttpOnly
 * session cookie it can't read, the server validates and silently
 * refreshes it on each authenticated request.
 *
 * Must be awaited: const supabase = await createSessionClient();
 */
export async function createSessionClient() {
  const cookieStore = await cookies();
  return createServerClient(SUPABASE_URL, ANON_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, { ...options, httpOnly: true, sameSite: "lax", path: "/" })
          );
        } catch {
          // Server Components can't write cookies — safe to ignore;
          // the refreshed session still applies to this request.
        }
      },
    },
  });
}

/**
 * Response-bound session client — for routes that return redirects,
 * where cookies() writes may not merge into a redirect response.
 * Reads from the request jar, writes onto the NextResponse object.
 *
 * Usage:
 *   const res = NextResponse.redirect(url);
 *   const supabase = createRedirectClient(req, res);
 *   // ... auth work ...
 *   return res;
 */
export function createRedirectClient(req: NextRequest, res: NextResponse) {
  return createServerClient(SUPABASE_URL, ANON_KEY, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (cookiesToSet) => {
        cookiesToSet.forEach(({ name, value, options }) =>
          res.cookies.set(name, value, { ...options, httpOnly: true, sameSite: "lax", path: "/" })
        );
      },
    },
  });
}

/**
 * Anonymous client — no session, only public RLS policies apply.
 * Use for public reads (available listings, impact stats, stories).
 */
export function createAnonClient() {
  return createServerClient(SUPABASE_URL, ANON_KEY, {
    cookies: { getAll: () => [], setAll: () => {} },
  });
}

/**
 * Service-role client — bypasses RLS entirely.
 * Use ONLY in admin routes after verifying the admin HMAC token.
 */
export function createAdminClient() {
  if (!SERVICE_ROLE_KEY) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return createSupabaseClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
