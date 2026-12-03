import { NextResponse } from "next/server";
import { z } from "zod";
import { createSessionClient } from "@/lib/supabase/server";

const Schema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = Schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  // Cookie-backed client — the session is written into an HttpOnly
  // cookie automatically, never exposed to JavaScript.
  const supabase = await createSessionClient();

  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email.trim().toLowerCase(),
    password: parsed.data.password,
  });

  if (error || !data.session) {
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }

  // The same client now holds the user's session — profile read runs
  // under their identity, RLS applies.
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
