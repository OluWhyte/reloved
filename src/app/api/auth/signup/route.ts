import { NextResponse } from "next/server";
import { z } from "zod";
import { createSessionClient } from "@/lib/supabase/server";

const Schema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  phone: z.string().optional(),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid signup payload" }, { status: 400 });
  }

  // Cookie-backed client — if signup returns a session (email
  // confirmation off), it's stored in the HttpOnly cookie automatically.
  const supabase = await createSessionClient();

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email.trim().toLowerCase(),
    password: parsed.data.password,
    options: {
      data: {
        name: parsed.data.name.trim(),
        phone: parsed.data.phone?.trim() || null,
      },
    },
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (!data.user) return NextResponse.json({ error: "Signup failed" }, { status: 400 });

  if (data.session) {
    // Session exists — create the profile row under the user's identity.
    await supabase.from("profiles").upsert({
      id: data.user.id,
      name: parsed.data.name.trim(),
      phone: parsed.data.phone?.trim() || null,
      karma_points: 0,
    });

    return NextResponse.json({
      user: {
        id: data.user.id,
        name: parsed.data.name.trim(),
        email: data.user.email,
        phone: parsed.data.phone?.trim() || null,
        karmaPoints: 0,
        createdAt: data.user.created_at,
      },
      needsVerification: false,
    });
  }

  // No session — email confirmation is pending. The profile will be
  // created in /api/auth/callback when they click the verification link.
  return NextResponse.json({
    user: {
      id: data.user.id,
      name: parsed.data.name.trim(),
      email: data.user.email,
      phone: parsed.data.phone?.trim() || null,
      karmaPoints: 0,
      createdAt: data.user.created_at,
    },
    needsVerification: true,
  });
}
