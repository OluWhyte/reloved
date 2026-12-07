import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";

export async function GET(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin.ok) return admin.response;
  const { supabase } = admin;

  const { data, error } = await supabase
    .from("profiles")
    .select("id, name, phone, karma_points, role, created_at")
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({
    users: (data ?? []).map((u) => ({
      id: u.id,
      name: u.name,
      phone: u.phone ?? "",
      karmaPoints: u.karma_points,
      role: u.role,
      createdAt: u.created_at,
    })),
  });
}
