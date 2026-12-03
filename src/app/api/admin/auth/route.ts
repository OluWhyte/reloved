import { NextRequest, NextResponse } from "next/server";
import { makeAdminToken, verifyAdminToken } from "@/lib/admin-auth";

// POST /api/admin/auth — exchange admin credentials for a token
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const { email, password } = body as { email?: string; password?: string };

  if (
    email === process.env.ADMIN_EMAIL &&
    password === process.env.ADMIN_PASSWORD
  ) {
    return NextResponse.json({ token: makeAdminToken() });
  }

  return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
}

// GET /api/admin/auth — verify token from Authorization header
export async function GET(req: NextRequest) {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : auth;

  if (verifyAdminToken(token)) {
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
