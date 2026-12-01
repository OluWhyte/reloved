"use client";

import type { Claim, Listing } from "@/lib/types";
import { formatNaira } from "@/lib/delivery";
import { Card, Button, LinkButton, Badge } from "@/components/ui";

export function ClaimsList({ claims, listings, onPay, onPickup, onReceipt }: {
  claims: Claim[];
  listings: Listing[];
  onPay: (c: Claim) => void;
  onPickup: (c: Claim) => void;
  onReceipt: (c: Claim) => void;
}) {
  return (
    <Card className="space-y-3 p-5">
      <h2 className="font-black">My claims ({claims.length})</h2>
      {claims.length === 0 && <p className="text-sm text-stone-400">No claims yet.</p>}
      {claims.map((c) => {
        const l = listings.find((x) => x.id === c.listingId);
        return (
          <div key={c.id} className="rounded-lg border border-stone-200 p-3 text-sm space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold break-words">{l?.title ?? "Item"}</span>
              <Badge variant="muted">{c.deliveryMethod}</Badge>
              <Badge>{c.status.replace("_", " ")}</Badge>
            </div>
            <div className="flex flex-wrap gap-2">
              {c.deliveryMethod === "courier" && c.status === "pending" && (
                <Button size="sm" onClick={() => onPay(c)}>Pay {formatNaira(c.fee)}</Button>
              )}
              {c.deliveryMethod === "pickup" && (c.status === "pending" || c.status === "locked") && (
                <Button size="sm" variant="dark" onClick={() => onPickup(c)}>Confirm pickup</Button>
              )}
              {["paid", "pickup_confirmed", "in_transit", "locked"].includes(c.status) && (
                <Button size="sm" onClick={() => onReceipt(c)}>Confirm receipt</Button>
              )}
              {c.status === "delivered" && (
                <LinkButton href="/impact" size="sm" variant="ghost">Thank-you story</LinkButton>
              )}
            </div>
          </div>
        );
      })}
    </Card>
  );
}
