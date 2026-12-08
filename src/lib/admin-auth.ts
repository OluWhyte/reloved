/**
 * Admin authentication helper.
 *
 * Uses Supabase session cookie — the signed-in user must have
 * profiles.role = 'admin'. No HMAC tokens, no env-var passwords.
 */
import { NextResponse } from "next/server";
import { createAdminClient, createSessionClient } from "@/lib/supabase/server";

export type AdminAuthResult =
  | {
      ok: true;
      supabase: ReturnType<typeof createAdminClient>;
      /** The signed-in admin, for audit columns such as `reviewed_by`. */
      user: { id: string; email: string };
    }
  | { ok: false; response: NextResponse };

export async function requireAdmin(): Promise<AdminAuthResult> {
  try {
    const sessionClient = await createSessionClient();
    const { data: { user } } = await sessionClient.auth.getUser();

    if (!user) {
      return {
        ok: false,
        response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
      };
    }

    const adminClient = createAdminClient();
    const { data: profile } = await adminClient
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profile?.role !== "admin") {
      return {
        ok: false,
        response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
      };
    }

    return { ok: true, supabase: adminClient, user: { id: user.id, email: user.email ?? "" } };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
}
