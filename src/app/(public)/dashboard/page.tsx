"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-api";
import { api, firstName } from "@/lib/api";
import type { Claim, Listing } from "@/lib/types";
import { useDashboardActions } from "@/components/dash-actions";
import { ClaimsList } from "@/components/ClaimsList";
import { MyListings } from "@/components/MyListings";
import { AttentionPanel } from "@/components/AttentionPanel";
import { Card, LinkButton, PageHeader } from "@/components/ui";

export default function DashboardPage() {
  const { user } = useAuth();
  const [myListings, setMyListings] = useState<Listing[]>([]);
  const [myClaims, setMyClaims] = useState<Claim[]>([]);
  const [listingClaims, setListingClaims] = useState<Claim[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!user) return;
    try {
      const [{ items }, { claims: recipientClaims }] = await Promise.all([
        api.myListings(),
        api.claims({ recipientId: user.id }),
      ]);
      setMyListings(items);
      setMyClaims(recipientClaims);

      if (items.length > 0) {
        const claimsPerListing = await Promise.all(
          items.map((l) => api.listingClaims(l.id))
        );
        setListingClaims(claimsPerListing.flatMap((r) => r.claims));
      } else {
        setListingClaims([]);
      }
    } catch {
      // keep previous data on failure
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const t = setTimeout(reload, 0);
    return () => clearTimeout(t);
  }, [reload]);

  const { confirmPickup, confirmReceipt } = useDashboardActions(reload);

  if (!user) return (
    <div className="py-16 text-center text-stone-400">
      Sign in first.{" "}
      <a href="/signin" className="font-semibold text-stone-900 underline">Sign in</a>
    </div>
  );

  // The listings that back the user's own claims (needed by AttentionPanel for titles)
  const claimListings = myListings.filter((l) =>
    myClaims.some((c) => c.listingId === l.id)
  );

  return (
    <div className="space-y-5 py-6">

      {/* Welcome card */}
      <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div>
          <PageHeader title={`Hi ${firstName(user.name)}`} />
          <p className="mt-1 text-sm text-stone-500">
            <span className="font-semibold text-stone-900">{user.karmaPoints}</span>{" "}
            karma point{user.karmaPoints !== 1 ? "s" : ""}
          </p>
        </div>
        <LinkButton href="/list">+ List item</LinkButton>
      </Card>

      {loading ? (
        <div className="py-16 text-center text-stone-400">Loading dashboard…</div>
      ) : (
        <>
          {/* Attention panel — only renders when there's something to act on */}
          <AttentionPanel
            myListings={myListings}
            listingClaims={listingClaims}
            myClaims={myClaims}
            claimListings={claimListings}
            onAction={reload}
          />

          {/* Summary cards */}
          <div className="grid gap-5 lg:grid-cols-2">
            <MyListings listings={myListings} claims={listingClaims} onPick={reload} />
            <ClaimsList
              claims={myClaims}
              listings={myListings}
              onPickup={confirmPickup}
              onReceipt={confirmReceipt}
            />
          </div>
        </>
      )}
    </div>
  );
}
