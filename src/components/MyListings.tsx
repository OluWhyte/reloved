"use client";

import Link from "next/link";
import { api } from "@/lib/api";
import type { Claim, Listing } from "@/lib/types";
import { Card, Button, Badge } from "@/components/ui";

export function MyListings({ listings, claims, onPick }: {
  listings: Listing[];
  claims: Claim[];
  onPick: () => void;
}) {
  const pick = async (claimId: string) => {
    try { await api.claimAction(claimId, "choose"); } catch { /* ignore */ }
    onPick();
  };

  return (
    <Card className="space-y-3 p-5">
      <h2 className="font-black">My listings ({listings.length})</h2>
      {listings.length === 0 && <p className="text-sm text-stone-400">Nothing listed yet.</p>}
      {listings.map((l) => {
        const listingClaims = claims.filter((c) => c.listingId === l.id);
        return (
          <div key={l.id} className="rounded-lg border border-stone-200 p-3 text-sm space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <Link className="font-bold underline break-words" href={`/items/${l.id}`}>{l.title}</Link>
              <Badge variant={l.status === "available" ? "default" : "dark"}>{l.status}</Badge>
            </div>
            <div className="text-stone-500 text-xs">Delivery code: {l.deliveryCode}</div>
            {listingClaims.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-stone-50 px-3 py-2">
                <span className="min-w-0 break-words text-xs text-stone-700">
                  {c.recipientName} · {c.deliveryMethod} · {c.status}
                </span>
                {!l.lockedClaimId && l.selectionMethod === "manual" && (
                  <Button size="sm" onClick={() => pick(c.id)}>Pick</Button>
                )}
                {l.lockedClaimId === c.id && (
                  <Badge variant="dark">Chosen</Badge>
                )}
              </div>
            ))}
          </div>
        );
      })}
    </Card>
  );
}
