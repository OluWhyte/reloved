import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";

export async function GET(req: Request) {
  const auth = await requireAuth();
  if (!auth.ok) return auth.response;
  const { user, supabase } = auth;

  const { data: profile } = await supabase
    .from("profiles")
    .select("name, phone, karma_points")
    .eq("id", user.id)
    .single();

  // If no profile row yet (can happen in the brief window between signup and
  // the upsert completing), fall back to user_metadata set during signup.
  const name = profile?.name
    ?? user.user_metadata?.name
    ?? user.email?.split("@")[0]
    ?? "User";

  // If profile row is missing entirely, create it now so future calls work.
  if (!profile) {
    await supabase.from("profiles").upsert({
      id: user.id,
      name,
      phone: user.user_metadata?.phone ?? null,
      karma_points: 0,
    });
  }

  return NextResponse.json({
    user: {
      id: user.id,
      name,
      email: user.email,
      phone: profile?.phone ?? user.user_metadata?.phone ?? null,
      karmaPoints: profile?.karma_points ?? 0,
    },
  });
}
