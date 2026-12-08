"use client";

import { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import type { Claim, Listing } from "@/lib/types";
import { Card, Button, Badge } from "@/components/ui";

const STATUS_VARIANT: Record<string, "default" | "dark" | "muted"> = {
  available:  "default",
  locked:     "dark",
  in_transit: "dark",
  delivered:  "dark",
};

function claimStatusLabel(c: Claim): string {
  if (c.arrangedDate) return `Handover ${formatDate(c.arrangedDate)}`;
  const map: Record<string, string> = {
    pending:          "Applied",
    locked:           "Locked",
    paid:             "Paid",
    pickup_confirmed: "Pickup confirmed",
    in_transit:       "In transit",
    delivered:        "Delivered ✓",
  };
  return map[c.status] ?? c.status;
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-NG", {
    day: "numeric", month: "short", year: "numeric",
  });
}

function ListingItems({ listings, claims, onPick }: {
  listings: Listing[];
  claims: Claim[];
  onPick: () => void;
}) {
  const pick = async (claimId: string) => {
    try { await api.claimAction(claimId, "choose"); } catch { /* ignore */ }
    onPick();
  };

  if (listings.length === 0) {
    return (
      <p className="text-sm text-stone-400">
        Nothing listed yet.{" "}
        <Link href="/list" className="font-semibold text-stone-900 underline">
          List your first item →
        </Link>
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {listings.map((l) => {
        const listingClaims = claims.filter((c) => c.listingId === l.id);
        const chosenClaim   = listingClaims.find((c) => c.id === l.lockedClaimId);
        const pendingClaims = listingClaims.filter(
          (c) => c.status === "pending" && c.id !== l.lockedClaimId
        );

        return (
          <div key={l.id} className="rounded-lg border border-stone-200 p-3 text-sm space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <Link className="font-bold underline break-words hover:text-stone-600" href={`/dashboard/listings/${l.id}`}>
                {l.title}
              </Link>
              <Badge variant={STATUS_VARIANT[l.status] ?? "muted"}>
                {l.status.replace("_", " ")}
              </Badge>
            </div>
            <p className="text-xs text-stone-400">
              Handover code: <span className="font-mono font-semibold">{l.deliveryCode}</span> — 
              <span className="text-stone-400">show it only when you hand the item over</span>
            </p>
            {chosenClaim && (
              <div className="rounded-lg bg-stone-900 px-3 py-2 text-xs text-white space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{chosenClaim.recipientName}</span>
                  <span className="opacity-70">{claimStatusLabel(chosenClaim)}</span>
                </div>
                <div className="opacity-60">{chosenClaim.deliveryMethod}</div>
                {chosenClaim.adminNotes && <div className="opacity-80 italic">{chosenClaim.adminNotes}</div>}
              </div>
            )}
            {!l.lockedClaimId && l.selectionMethod === "manual" && pendingClaims.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-semibold text-stone-500">
                  {pendingClaims.length} applicant{pendingClaims.length !== 1 ? "s" : ""}
                </p>
                {pendingClaims.map((c) => (
                  <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-stone-50 px-3 py-2">
                    <span className="min-w-0 break-words text-xs text-stone-700">
                      {c.recipientName} · {c.deliveryMethod}
                    </span>
                    <Button size="sm" onClick={() => pick(c.id)}>Choose</Button>
                  </div>
                ))}
              </div>
            )}
            {l.selectionMethod === "fcfs" && listingClaims.length > 0 && !l.lockedClaimId && (
              <p className="text-xs text-stone-400">
                {listingClaims.length} claim{listingClaims.length !== 1 ? "s" : ""} — first to apply gets it.
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

// bare=true: renders just the list (used inside the tab panel which is already a card)
// bare=false: wraps in a collapsible Card with count header (used on mobile)
export function MyListings({ listings, claims, onPick, bare = false }: {
  listings: Listing[];
  claims: Claim[];
  onPick: () => void;
  bare?: boolean;
}) {
  const [open, setOpen] = useState(false);

  if (bare) {
    return <ListingItems listings={listings} claims={claims} onPick={onPick} />;
  }

  return (
    <Card>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-4 p-5 text-left"
      >
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-stone-400">My listings</p>
          <p className="mt-1 text-3xl font-black text-stone-900">{listings.length}</p>
        </div>
        <svg
          className={`h-5 w-5 shrink-0 text-stone-400 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {open && (
        <div className="border-t border-stone-100 px-5 pb-5 pt-4">
          <ListingItems listings={listings} claims={claims} onPick={onPick} />
        </div>
      )}
    </Card>
  );
}
