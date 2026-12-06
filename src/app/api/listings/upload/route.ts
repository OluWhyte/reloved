import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";

const MAX_FILES = 5;
const MAX_BYTES = 3 * 1024 * 1024; // 3 MB
const ALLOWED_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"];

/**
 * POST /api/listings/upload
 *
 * Accepts multipart/form-data with up to 5 image files.
 * Authenticated users: uploads under listings/{userId}/...
 * Guest users: uploads under listings/guest/...  (uses admin client)
 * Returns the public URLs.
 */
export async function POST(req: Request) {
  const auth = await requireAuth();
  const isGuest = !auth.ok;

  // Guests are allowed — photos go into a guest/ folder
  const folderPrefix = isGuest ? "guest" : auth.user.id;

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const files = formData.getAll("files") as File[];

  if (files.length === 0) {
    return NextResponse.json({ error: "At least one photo is required" }, { status: 400 });
  }
  if (files.length > MAX_FILES) {
    return NextResponse.json({ error: `Maximum ${MAX_FILES} photos allowed` }, { status: 400 });
  }

  for (const file of files) {
    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json(
        { error: `${file.name} is not a supported image type` },
        { status: 400 }
      );
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: `${file.name} exceeds the 3 MB limit` },
        { status: 400 }
      );
    }
  }

  // Always use admin client for uploads — storage RLS is enforced at
  // the API layer (file type, size, auth check above)
  const supabase = createAdminClient();
  const urls: string[] = [];

  for (const file of files) {
    const ext = file.name.split(".").pop() ?? "jpg";
    const path = `${folderPrefix}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const buffer = await file.arrayBuffer();

    const { error } = await supabase.storage
      .from("listings")
      .upload(path, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (error) {
      return NextResponse.json({ error: `Upload failed: ${error.message}` }, { status: 500 });
    }

    const { data } = supabase.storage.from("listings").getPublicUrl(path);
    urls.push(data.publicUrl);
  }

  return NextResponse.json({ urls });
}
