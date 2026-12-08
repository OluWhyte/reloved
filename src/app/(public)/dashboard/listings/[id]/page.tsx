"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/auth-api";
import { api } from "@/lib/api";
import type { Claim, Listing } from "@/lib/types";
import { Card, Button, PageHeader } from "@/components/ui";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-NG", {
    day: "numeric", month: "short", year: "numeric",
  });
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-NG", {
    day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

const STATUS_COLOR: Record<string, string> = {
  pending:          "bg-stone-100 text-stone-600",
  locked:           "bg-blue-50 text-blue-700",
  paid:             "bg-blue-50 text-blue-700",
  pickup_confirmed: "bg-amber-50 text-amber-700",
  in_transit:       "bg-amber-50 text-amber-700",
  delivered:        "bg-green-50 text-green-700",
};

const STATUS_LABEL: Record<string, string> = {
  pending:          "Waiting",
  locked:           "Claimed — coordinating",
  paid:             "Paid",
  pickup_confirmed: "Pickup confirmed",
  in_transit:       "In transit",
  delivered:        "Delivered ✓",
};

function StatusPill({ status }: { status: string }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-xs font-semibold ${STATUS_COLOR[status] ?? "bg-stone-100 text-stone-600"}`}>
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 border-b border-stone-100 last:border-0">
      <span className="text-xs text-stone-400 uppercase tracking-wide shrink-0">{label}</span>
      <span className="text-sm font-medium text-stone-900 text-right">{value}</span>
    </div>
  );
}

export default function DonorListingPage() {
  return (
    <Suspense fallback={<div className="py-16 text-center text-stone-400">Loading…</div>}>
      <DonorListingContent />
    </Suspense>
  );
}

function DonorListingContent() {
  const { id } = useParams<{ id: string }>();
  const { user, ready } = useAuth();
  const router = useRouter();
  const [listing, setListing] = useState<Listing | null>(null);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [loading, setLoading] = useState(true);
  const [picking, setPicking] = useState<string | null>(null);

  // Redirect to sign in if not authenticated
  useEffect(() => {
    if (ready && !user) {
      router.replace(`/signin?redirect=/dashboard/listings/${id}`);
    }
  }, [ready, user, router, id]);

  const reload = useCallback(async () => {
    if (!user) return;
    try {
      const [{ item }, { claims }] = await Promise.all([
        api.listing(id),
        api.listingClaims(id),
      ]);
      if (item.donorId !== user.id) { router.replace("/dashboard"); return; }
      setListing(item);
      setClaims(claims);
    } catch {
      router.replace("/dashboard");
    } finally {
      setLoading(false);
    }
  }, [id, user, router]);

  useEffect(() => { const t = setTimeout(reload, 0); return () => clearTimeout(t); }, [reload]);

  if (loading) return <div className="py-16 text-center text-stone-400">Loading…</div>;
  if (!listing) return null;

  const activeClaim = claims.find((c) => c.id === listing.lockedClaimId) ?? null;
  // For manual selection, show all pending claims that haven't been chosen
  const pendingApplicants = claims.filter((c) => c.status === "pending" && c.id !== listing.lockedClaimId);

  const pick = async (claimId: string) => {
    setPicking(claimId);
    try { await api.claimAction(claimId, "choose"); await reload(); } finally { setPicking(null); }
  };

  // A handover is closed by the recipient (with the handover code this page
  // shows them) or by an admin from /admin/claims — never by the donor, so
  // there is no action here. See confirm_receipt in api/claims/[id]/route.ts.

  return (
    <div className="max-w-2xl space-y-5 py-6">

      {/* Back */}
      <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sm text-stone-500 hover:text-stone-900 transition-colors">
        <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
        </svg>
        Back to dashboard
      </Link>

      {/* ── Listing header ─────────────────────────────────────── */}
      <div className="space-y-1">
        <PageHeader title={listing.title} />
        <p className="text-sm text-stone-500">{listing.location} · {listing.category} · {listing.condition}</p>
        <p className="text-xs text-stone-400 font-mono">Code: {listing.deliveryCode}</p>
      </div>

      {/* ── Released notice ────────────────────────────────────── */}
      {listing.status === "available" && claims.length > 0 && (
        <div className="border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          A previous claim was released by admin. Your item is available again.
        </div>
      )}

      {/* ── No claims yet ──────────────────────────────────────── */}
      {claims.length === 0 && (
        <Card className="p-8 text-center space-y-1">
          <p className="font-semibold text-stone-900">No claims yet</p>
          <p className="text-sm text-stone-400">Your listing is live. Check back soon.</p>
        </Card>
      )}

      {/* ── Active / locked claim ──────────────────────────────── */}
      {activeClaim && (
        <Card className="overflow-hidden">
          <div className="bg-stone-900 px-5 py-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-stone-400">Current claimant</p>
              <p className="text-lg font-black text-white mt-0.5">{activeClaim.recipientName}</p>
            </div>
            <StatusPill status={activeClaim.status} />
          </div>
          <div className="p-5 space-y-0">
            <Row label="Delivery" value={<span className="capitalize">{activeClaim.deliveryMethod}</span>} />
            <Row label="Claimed" value={formatDateTime(activeClaim.createdAt)} />
            {activeClaim.arrangedDate && (
              <Row label="Handover date" value={formatDate(activeClaim.arrangedDate)} />
            )}
          </div>
          {activeClaim.adminNotes && (
            <div className="border-t border-stone-100 bg-stone-50 px-5 py-4 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-widest text-stone-400">Note from admin</p>
              <p className="text-sm text-stone-700">{activeClaim.adminNotes}</p>
            </div>
          )}
          {["locked", "paid", "pickup_confirmed", "in_transit"].includes(activeClaim.status) && (
            <div className="border-t border-stone-100 bg-stone-50 px-5 py-4 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-widest text-stone-400">
                At the handover
              </p>
              {listing.deliveryCode && (
                <>
                  <p className="text-sm text-stone-700">
                    Show this code to {activeClaim.recipientName}. They type it in to confirm
                    the item changed hands:
                  </p>
                  <p className="font-mono text-2xl font-black tracking-[0.3em] text-stone-900">
                    {listing.deliveryCode}
                  </p>
                </>
              )}
              <p className="text-xs text-stone-500">
                The recipient confirms the handover, not you — a donor confirming their own
                handover is not proof of anything. If they can&rsquo;t, an admin will call you
                and close the claim for you.
              </p>
            </div>
          )}
        </Card>
      )}

      {/* ── Applicants (manual selection only) ────────────────── */}
      {listing.selectionMethod === "manual" && pendingApplicants.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-black">
              {pendingApplicants.length} applicant{pendingApplicants.length !== 1 ? "s" : ""}
            </h2>
            {!listing.lockedClaimId && (
              <p className="text-xs text-stone-400">Pick one to give your item to</p>
            )}
          </div>

          {pendingApplicants.map((c) => (
            <Card key={c.id} className="p-4">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-semibold text-stone-900 truncate">{c.recipientName}</p>
                  <p className="text-xs text-stone-400 capitalize mt-0.5">
                    {c.deliveryMethod} · applied {formatDate(c.createdAt)}
                  </p>
                </div>
                {/* Only show Choose if no one has been locked in yet */}
                {!listing.lockedClaimId && (
                  <Button
                    size="sm"
                    onClick={() => pick(c.id)}
                    disabled={picking === c.id}
                  >
                    {picking === c.id ? "Choosing…" : "Give to this person"}
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

    </div>
  );
}
