import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import {
  PUBLIC_BUCKET,
  STAGED_BUCKET,
  STAGED_PREFIX,
  publicPhotoUrl,
} from "@/lib/storage";

const MAX_FILES = 5;
const MAX_BYTES = 3 * 1024 * 1024; // 3 MB
const ALLOWED_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"];

/**
 * POST /api/listings/upload
 *
 * Accepts multipart/form-data with up to 5 image files.
 *
 * Authenticated users: uploads under listings/{userId}/... in the PUBLIC
 *   `listings` bucket and gets back public URLs.
 * Guest users: uploads under guest/... in the PRIVATE `guest-uploads` bucket and
 *   gets back staged refs (`guest-uploads/guest/...`), not URLs. An unapproved
 *   guest photo therefore has no public URL at all — an abusive image cannot be
 *   linked to anyone before an admin looks at it. The ref becomes a public URL
 *   only when the submission is approved and the API copies the object across.
 *
 * The Turnstile token is deliberately *not* consumed here: tokens are
 * single-use, and the guest flow needs it for the listing POST that follows
 * (which is the write that publishes public content). Guest uploads are
 * instead bounded by a per-IP throttle plus the type/size/count caps below.
 */
export async function POST(req: Request) {
  const auth = await requireAuth();
  const isGuest = !auth.ok;

  // Guests are allowed — their photos stay private until an admin approves them
  const folderPrefix = isGuest ? "guest" : auth.user.id;
  const bucket = isGuest ? STAGED_BUCKET : PUBLIC_BUCKET;

  if (isGuest) {
    const ip = clientIp(req);
    const limit = rateLimit(`guest-upload:${ip}`, 10, 60 * 60 * 1000);
    if (!limit.ok) {
      return NextResponse.json(
        { error: "Too many photo uploads from this network. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfter) } }
      );
    }
  }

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

  // Always use the admin client for uploads — storage RLS is enforced at
  // the API layer (file type, size, auth check above), and the staging bucket
  // has no policies at all, so only the service role can write to it.
  const supabase = createAdminClient();
  const refs: string[] = [];

  for (const file of files) {
    const ext = file.name.split(".").pop() ?? "jpg";
    const path = `${folderPrefix}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const buffer = await file.arrayBuffer();

    const { error } = await supabase.storage
      .from(bucket)
      .upload(path, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (error) {
      // The private bucket arrives with the quarantine migration. Reporting it
      // as a 503 with the file to apply beats a bare 500 that looks like a bug.
      if (/bucket/i.test(error.message)) {
        return NextResponse.json(
          {
            error:
              "Photo staging is not set up yet — apply supabase/migrations/20250112000000_guest_listing_quarantine.sql",
          },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: `Upload failed: ${error.message}` }, { status: 500 });
    }

    // Guests get a bucket ref (private); donors get a public URL.
    refs.push(isGuest ? `${STAGED_PREFIX}${path}` : publicPhotoUrl(path));
  }

  return NextResponse.json({ urls: refs, staged: isGuest });
}
