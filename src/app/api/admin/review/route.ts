import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import {
  PUBLIC_BUCKET,
  STAGED_BUCKET,
  STAGED_PREFIX,
  isStagedRef,
  publicPathFromUrl,
  publicPhotoUrl,
  stagedPathFromRef,
} from "@/lib/storage";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * GET /api/admin/review
 * Returns every guest submission waiting for review. The source of truth is
 * `guest_listings` — the service-role-only quarantine table — not
 * `listings.needs_review`, because guest rows never enter `listings` until an
 * admin approves them. See 20250112000000_guest_listing_quarantine.sql.
 *
 * PATCH /api/admin/review
 * Approve: copies the staged photos into the public bucket, then calls
 *   promote_guest_listing(), which creates the public listing and marks the
 *   submission promoted in one transaction (idempotent).
 * Remove: calls reject_guest_listing() and deletes the photos, so a rejected
 *   submission leaves nothing publicly reachable behind.
 */

/** Signed URLs only need to survive one review session. */
const SIGNED_URL_TTL = 60 * 60; // 1 hour

/**
 * Guest photos sit in the private `guest-uploads` bucket, so the submission
 * holds refs (`guest-uploads/guest/x.jpg`), not URLs. Swap them for short-lived
 * signed URLs so the review screen can render them; anything already public
 * (rows submitted before this migration) passes through untouched.
 */
async function signPhotos(supabase: SupabaseClient, refs: string[]): Promise<string[]> {
  const paths = refs.map(stagedPathFromRef).filter((p): p is string => Boolean(p));
  const signed = new Map<string, string>();

  if (paths.length > 0) {
    const { data, error } = await supabase.storage
      .from(STAGED_BUCKET)
      .createSignedUrls(paths, SIGNED_URL_TTL);

    if (error) {
      console.warn("[admin/review] could not sign staged photos:", error.message);
    }
    for (const entry of data ?? []) {
      if (entry.signedUrl && entry.path) signed.set(entry.path, entry.signedUrl);
    }
  }

  return refs
    .map((ref) => {
      const path = stagedPathFromRef(ref);
      if (path) return signed.get(path) ?? "";
      return ref; // already a public URL
    })
    .filter((url) => url.length > 0);
}

/**
 * Copy staged guest photos into the public `listings` bucket and return public
 * URLs in the original order. `upsert: true` so a retry after a failed promote
 * does not trip over objects the first attempt already copied.
 */
async function copyStagedPhotos(
  supabase: SupabaseClient,
  refs: string[]
): Promise<{ ok: true; photos: string[] } | { ok: false; error: string }> {
  const photos: string[] = [];

  for (const ref of refs) {
    if (!isStagedRef(ref)) {
      photos.push(ref); // legacy row: already a public URL
      continue;
    }

    const path = ref.slice(STAGED_PREFIX.length);
    const { data: blob, error: readError } = await supabase.storage
      .from(STAGED_BUCKET)
      .download(path);

    if (readError || !blob) {
      return { ok: false, error: `Could not read staged photo ${path}: ${readError?.message ?? "empty"}` };
    }

    const { error: writeError } = await supabase.storage
      .from(PUBLIC_BUCKET)
      .upload(path, await blob.arrayBuffer(), {
        contentType: blob.type || "image/jpeg",
        upsert: true,
      });

    if (writeError) {
      return { ok: false, error: `Could not publish photo ${path}: ${writeError.message}` };
    }

    photos.push(publicPhotoUrl(path));
  }

  return { ok: true, photos };
}

/** Best effort: these objects are unreachable once the bucket is private. */
async function deletePhotos(supabase: SupabaseClient, refs: string[]): Promise<void> {
  const staged = refs.map(stagedPathFromRef).filter((p): p is string => Boolean(p));
  const published = refs.map(publicPathFromUrl).filter((p): p is string => Boolean(p));

  if (staged.length > 0) {
    const { error } = await supabase.storage.from(STAGED_BUCKET).remove(staged);
    if (error) console.warn("[admin/review] could not delete staged photos:", error.message);
  }
  if (published.length > 0) {
    const { error } = await supabase.storage.from(PUBLIC_BUCKET).remove(published);
    if (error) console.warn("[admin/review] could not delete published photos:", error.message);
  }
}

export async function GET() {
  const admin = await requireAdmin();
  if (!admin.ok) return admin.response;
  const { supabase } = admin;

  const { data, error } = await supabase
    .from("guest_listings")
    .select(
      "id, title, donor_name, donor_phone, donor_email, delivery_code, category, location, condition, estimated_value, value_currency, photos, created_at"
    )
    .eq("review_status", "pending")
    .order("created_at", { ascending: true });

  if (error) {
    if (error.code === "PGRST205" || error.code === "42P01") {
      return NextResponse.json(
        {
          error:
            "guest_listings is missing — apply supabase/migrations/20250112000000_guest_listing_quarantine.sql",
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const listings = await Promise.all(
    (data ?? []).map(async (l) => ({
      id: l.id,
      title: l.title,
      donorName: l.donor_name,
      donorPhone: l.donor_phone ?? "",
      donorEmail: l.donor_email ?? "",
      // Shown to the admin so they can later match a guest who quotes it.
      deliveryCode: l.delivery_code,
      category: l.category,
      location: l.location,
      condition: l.condition,
      estimatedValue: l.estimated_value,
      valueCurrency: l.value_currency,
      // Staged refs → 1-hour signed URLs; the admin's browser never gets a
      // permanent link to an unapproved image.
      photos: await signPhotos(supabase, (l.photos ?? []) as string[]),
      createdAt: l.created_at,
    }))
  );

  return NextResponse.json({ listings });
}

export async function PATCH(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin.ok) return admin.response;
  const { supabase, user } = admin;

  const body = await req.json().catch(() => ({}));
  const { id, action } = body as { id: string; action: "approve" | "remove" };

  if (!id || !["approve", "remove"].includes(action)) {
    return NextResponse.json({ error: "id and action (approve|remove) required" }, { status: 400 });
  }

  // One row read, so both branches work from the same snapshot.
  const { data: submission, error: readError } = await supabase
    .from("guest_listings")
    .select("photos, review_status")
    .eq("id", id)
    .maybeSingle();

  if (readError) {
    if (readError.code === "PGRST205" || readError.code === "42P01") {
      return NextResponse.json(
        {
          error:
            "guest_listings is missing — apply supabase/migrations/20250112000000_guest_listing_quarantine.sql",
        },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: readError.message }, { status: 500 });
  }
  if (!submission) return NextResponse.json({ error: "Submission not found" }, { status: 404 });

  const photos = (submission.photos ?? []) as string[];

  if (action === "approve") {
    // The photos are private, so they have to be copied into the public bucket
    // *before* the listing exists — otherwise the listing would briefly point at
    // images nobody can see. A failure here aborts the promotion: publishing an
    // item whose photos we could not move would leave a broken listing live.
    let publicPhotos: string[] | null = null;
    if (submission.review_status === "pending" && photos.length > 0) {
      const copied = await copyStagedPhotos(supabase, photos);
      if (!copied.ok) {
        console.error("[admin/review] photo copy failed:", copied.error);
        return NextResponse.json(
          { error: `${copied.error}. Nothing was published — fix the photo and try again.` },
          { status: 502 }
        );
      }
      publicPhotos = copied.photos;
    }

    // Creates the listings row with public fields only; the guest's phone,
    // email and provenance code stay in guest_listings.
    const { data: listingId, error } = await supabase.rpc("promote_guest_listing", {
      p_guest_id: id,
      p_admin_id: user.id,
      ...(publicPhotos ? { p_photos: publicPhotos } : {}),
    });

    if (error) {
      if (error.code === "P0002") {
        return NextResponse.json({ error: "Submission not found" }, { status: 404 });
      }
      // P0001: already rejected (or promoted without a listing id).
      if (error.code === "P0001") {
        return NextResponse.json({ error: error.message }, { status: 409 });
      }
      return NextResponse.json({ error: error.message, code: error.code }, { status: 500 });
    }

    // The public copies are the live ones now; the staged originals can go.
    // Only staged refs, never public URLs: a submission that was written while
    // the old code was still deployed already holds public URLs, and those are
    // exactly the objects the listing now points at.
    // Best effort — the staging bucket is private, so a leftover is unreachable.
    if (publicPhotos) {
      const stagedRefs = photos.filter(isStagedRef);
      if (stagedRefs.length > 0) await deletePhotos(supabase, stagedRefs);
    }

    return NextResponse.json({ ok: true, message: "Listing approved", listingId });
  }

  // remove — keep the submission as an audit record and take the photos down.
  const { data: rejected, error } = await supabase.rpc("reject_guest_listing", {
    p_guest_id: id,
    p_admin_id: user.id,
  });

  if (error) return NextResponse.json({ error: error.message, code: error.code }, { status: 500 });
  if (rejected === false) {
    return NextResponse.json({ error: "Submission not found or already reviewed" }, { status: 404 });
  }

  // Best effort: the submission is already rejected, so a storage hiccup must
  // not turn into a failed request. Leaving these behind would keep a rejected
  // image reachable to anyone holding a signed URL.
  await deletePhotos(supabase, photos);

  return NextResponse.json({ ok: true, message: "Listing removed" });
}

