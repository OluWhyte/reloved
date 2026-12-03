/**
 * Admin authentication helper.
 *
 * Admin routes use a separate HMAC token (not a Supabase user JWT).
 * After verifying that token the route uses the service-role client,
 * which bypasses RLS — this is intentional for admin operations only.
 */
import { NextResponse } from "next/server";
import { createHmac } from "crypto";
import { createAdminClient } from "@/lib/supabase/server";

const SECRET = process.env.ADMIN_SECRET ?? "reloved-admin-secret";
const PAYLOAD = "reloved-admin";

export function makeAdminToken(): string {
  const sig = createHmac("sha256", SECRET).update(PAYLOAD).digest("hex");
  return `${PAYLOAD}.${sig}`;
}

export function verifyAdminToken(token: string): boolean {
  return token === makeAdminToken();
}

export type AdminAuthResult =
  | { ok: true; supabase: ReturnType<typeof createAdminClient> }
  | { ok: false; response: NextResponse };

/**
 * Verify the admin Bearer token and return a service-role Supabase client.
 */
export function requireAdmin(req: Request): AdminAuthResult {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : auth;

  if (!verifyAdminToken(token)) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  return { ok: true, supabase: createAdminClient() };
}
