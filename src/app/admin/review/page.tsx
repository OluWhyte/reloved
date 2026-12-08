"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import AdminGuard from "@/app/admin/AdminGuard";
import PhotoLightbox from "@/components/PhotoLightbox";
import { Card, Button, Badge, PageHeader } from "@/components/ui";

type ReviewListing = {
  id: string;
  title: string;
  donorName: string;
  donorPhone: string;
  donorEmail: string;
  deliveryCode: string;
  category: string;
  location: string;
  condition: string;
  estimatedValue: number;
  valueCurrency: string;
  photos: string[];
  /**
   * How many photos the submission actually holds. `photos` is shorter when a
   * ref could not be signed, which is worth saying out loud rather than
   * silently showing an incomplete set.
   */
  photoCount: number;
  createdAt: string;
  /**
   * Which table this row came from. `guest` is a submission in the
   * `guest_listings` quarantine table (photos are staged, approved through
   * `promote_guest_listing`); `listing` is a row already in `listings` that
   * carries `needs_review` — pre-quarantine intake, or an item an admin took
   * down. Both are equally "not approved yet" and both are actionable here.
   */
  source: "guest" | "listing";
};

function ReviewContent() {
  const [listings, setListings] = useState<ReviewListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The photo being inspected full screen: `null` is closed, so every card on
  // the page shares one overlay instead of each owning a hidden modal.
  const [zoom, setZoom] = useState<{ photos: string[]; index: number; title: string } | null>(null);
  // Staged photos arrive as one-hour signed URLs, so a page left open can start
  // returning 404s. Tracked per URL — a refresh hands back fresh signatures and
  // the map resets itself, because the keys change with them.
  const [broken, setBroken] = useState<Record<string, boolean>>({});

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/review", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setListings(data.listings ?? []);
      }
    } catch {
      setListings([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // Deferred to the next tick: the effect body itself must not set state
  // synchronously (react-hooks/set-state-in-effect).
  useEffect(() => {
    const t = setTimeout(reload, 0);
    return () => clearTimeout(t);
  }, [reload]);

  const act = async (id: string, action: "approve" | "remove") => {
    setBusy(id);
    setError(null);
    try {
      const res = await fetch("/api/admin/review", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      if (!res.ok) {
        // Approve can fail after the photos were copied, or because the RPC is
        // missing — either way the admin has to see it, not a silent no-op.
        const data = await res.json().catch(() => ({}));
        setError(
          data.error ??
            `${action === "approve" ? "Approval" : "Removal"} failed (HTTP ${res.status}).`
        );
      }
      await reload();
    } catch {
      setError("Network error — nothing was changed. Try again.");
    } finally {
      setBusy(null);
    }
  };

  // Wider than the other admin screens on purpose: this one is a photo
  // decision, and a 3-up grid of ~350px frames beats ~270px ones.
  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader
        title="Review Queue"
        subtitle="Guest submissions and quarantined listings waiting for approval before going live"
      />

      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-black">Pending ({listings.length})</h2>
          <Button variant="ghost" size="sm" onClick={reload} disabled={loading}>Refresh</Button>
        </div>

        {loading && <p className="text-sm text-stone-500">Loading…</p>}

        {error && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
        )}

        {!loading && listings.length === 0 && (
          <p className="text-sm text-stone-400">No listings pending review. 🎉</p>
        )}

        {listings.map((l) => (
          <div key={l.id} className="rounded-xl border border-stone-200 p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-bold text-stone-900 break-words">{l.title}</p>
                <p className="text-xs text-stone-500 mt-0.5">
                  {l.category} · {l.condition} · {l.location}
                </p>
              </div>
              <Badge variant="dark">{l.source === "guest" ? "Guest" : "Quarantined"}</Badge>
            </div>

            {/* A row that is already a `listings` entry: approving it only
                clears the flag, so say so instead of implying a promotion. */}
            {l.source === "listing" && (
              <p className="rounded-lg bg-stone-50 px-3 py-2 text-xs text-stone-600">
                This item is already saved as a listing but is hidden from the public. Approving
                makes it live; removing deletes it for good.
              </p>
            )}

            {/* Every photo the guest uploaded, all of them on screen at once —
                the decision is made from these, so none may hide behind a
                horizontal scroll. `object-contain` keeps the whole frame: a
                cropped thumbnail can hide exactly the damage being looked for.
                Click any photo to inspect it full screen. */}
            {l.photos.length > 0 && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {l.photos.map((src, i) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setZoom({ photos: l.photos, index: i, title: l.title })}
                    aria-label={`Enlarge photo ${i + 1} of ${l.photos.length}`}
                    className="group relative aspect-square cursor-zoom-in overflow-hidden rounded-lg border border-stone-200 bg-stone-50"
                  >
                    {broken[src] ? (
                      <span className="absolute inset-0 grid place-items-center px-2 text-center text-[11px] leading-tight text-stone-400">
                        Couldn’t load — refresh
                      </span>
                    ) : (
                      <Image
                        src={src}
                        alt={`${l.title} — photo ${i + 1}`}
                        fill
                        sizes="(max-width: 640px) 50vw, 260px"
                        className="object-contain"
                        onError={() => setBroken((b) => ({ ...b, [src]: true }))}
                      />
                    )}
                    <span className="pointer-events-none absolute right-1.5 top-1.5 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
                      {i + 1}/{l.photos.length}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Distinct from "the guest sent no photos": the submission holds
                refs the API could not sign, so the admin would be judging a
                listing on a partial set. */}
            {l.photoCount > l.photos.length && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                {l.photoCount - l.photos.length} of {l.photoCount} photos could not be
                loaded from the staging bucket. Refresh before approving — or reject if
                they stay missing.
              </p>
            )}

            {/* Contact info */}
            <div className="grid grid-cols-2 gap-2 text-xs text-stone-600">
              <div><span className="font-semibold">Donor:</span> {l.donorName}</div>
              <div><span className="font-semibold">Phone:</span> {l.donorPhone || "—"}</div>
              {l.donorEmail && (
                <div className="col-span-2"><span className="font-semibold">Email:</span> {l.donorEmail}</div>
              )}
              {/* The guest provenance code: they can quote it later to prove the
                  item is theirs, or to ask for it to be removed. */}
              <div>
                <span className="font-semibold">Guest code:</span>{" "}
                <span className="font-mono tracking-widest">{l.deliveryCode}</span>
              </div>
              <div>
                <span className="font-semibold">Value:</span>{" "}
                {l.valueCurrency} {l.estimatedValue.toLocaleString()}
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-2">
              <Button
                size="sm"
                onClick={() => act(l.id, "approve")}
                disabled={busy === l.id}
              >
                {busy === l.id ? "…" : "Approve & publish"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  const message =
                    l.source === "guest"
                      ? "Reject this submission? It will not be published, its photos are deleted, and the submission is kept (admin-only) as an audit record."
                      : "Delete this listing? The row and its photos are removed for good. This is refused if the item is part of a completed handover — take it down from All Listings instead.";
                  if (confirm(message)) {
                    act(l.id, "remove");
                  }
                }}
                disabled={busy === l.id}
              >
                {l.source === "guest" ? "Reject & delete photos" : "Delete listing"}
              </Button>
            </div>
          </div>
        ))}
      </Card>

      {/* One overlay for the whole page, opened by whichever thumbnail was
          clicked. Rendered outside the cards so it is not clipped by them. */}
      <PhotoLightbox
        photos={zoom?.photos ?? []}
        index={zoom?.index ?? null}
        title={zoom?.title ?? ""}
        onIndexChange={(i) => setZoom((z) => (z ? { ...z, index: i } : z))}
        onClose={() => setZoom(null)}
      />
    </div>
  );
}

export default function AdminReviewPage() {
  return (
    <AdminGuard>
      <ReviewContent />
    </AdminGuard>
  );
}
