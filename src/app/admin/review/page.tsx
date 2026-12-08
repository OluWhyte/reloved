"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import AdminGuard from "@/app/admin/AdminGuard";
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
  createdAt: string;
};

function ReviewContent() {
  const [listings, setListings] = useState<ReviewListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader
        title="Review Queue"
        subtitle="Guest listings waiting for approval before going live"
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
              <Badge variant="dark">Guest</Badge>
            </div>

            {/* Photo strip */}
            {l.photos.length > 0 && (
              <div className="flex gap-2 overflow-x-auto">
                {l.photos.map((src, i) => (
                  <div key={i} className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-stone-100">
                    <Image src={src} alt="" fill sizes="80px" className="object-cover" />
                  </div>
                ))}
              </div>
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
                  if (
                    confirm(
                      "Reject this submission? It will not be published, its photos are deleted, and the submission is kept (admin-only) as an audit record."
                    )
                  ) {
                    act(l.id, "remove");
                  }
                }}
                disabled={busy === l.id}
              >
                Reject &amp; delete photos
              </Button>
            </div>
          </div>
        ))}
      </Card>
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
