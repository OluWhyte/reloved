"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth-api";
import { api, firstName } from "@/lib/api";
import type { Claim, Listing } from "@/lib/types";
import { useDashboardActions } from "@/components/dash-actions";
import { ClaimsList } from "@/components/ClaimsList";
import { MyListings } from "@/components/MyListings";
import { AttentionPanel } from "@/components/AttentionPanel";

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

  const claimListings = myListings.filter((l) =>
    myClaims.some((c) => c.listingId === l.id)
  );

  return (
    <div className="space-y-5 py-6">

      {/* ── Greeting (outside card) ───────────────────────────── */}
      <h1 className="text-2xl font-black sm:text-3xl">Hi, {firstName(user.name)}</h1>

      {/* ── Hero card ─────────────────────────────────────────── */}
      <div className="relative overflow-hidden rounded-2xl bg-stone-900 p-6 sm:p-8 text-white">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full border border-white/5" />
        <div className="pointer-events-none absolute -right-8 -top-8 h-48 w-48 rounded-full border border-white/5" />

        <div className="inline-flex flex-col">
          <p className="text-xs font-bold uppercase tracking-widest text-stone-500">Reloved Points</p>
          <p className="mt-1 text-5xl font-black tabular-nums sm:text-6xl">{user.karmaPoints}</p>
        </div>

        {/* Quick actions — bottom right of card */}
        <div className="absolute bottom-6 right-6 flex gap-2">
          <Link href="/browse" className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 transition-colors">
            Browse
          </Link>
          <Link href="/list" className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-stone-900 hover:bg-stone-100 transition-colors">
            List item
          </Link>
        </div>
      </div>
      <p className="-mt-4 text-[11px] text-stone-400">Earn 1 Reloved Point for each item you deliver.</p>

      {loading ? (
        <div className="py-16 text-center text-stone-400">Loading dashboard…</div>
      ) : (
        <>
          <AttentionPanel
            myListings={myListings}
            listingClaims={listingClaims}
            myClaims={myClaims}
            claimListings={claimListings}
            onAction={reload}
          />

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
