"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-api";
import { api, firstName } from "@/lib/api";
import type { Claim, Listing } from "@/lib/types";
import { useDashboardActions } from "@/components/dash-actions";
import { ClaimsList } from "@/components/ClaimsList";
import { MyListings } from "@/components/MyListings";
import { AttentionPanel } from "@/components/AttentionPanel";

// ── Tabbed activity panel ─────────────────────────────────────────────────────

function TabbedActivity({ myListings, listingClaims, myClaims, onPick, onPickup, onReceipt }: {
  myListings: Listing[];
  listingClaims: Claim[];
  myClaims: Claim[];
  onPick: () => void;
  onPickup: (c: Claim) => void;
  onReceipt: (c: Claim, code: string) => void;
}) {
  const [tab, setTab] = useState<"listings" | "claims">("listings");

  return (
    <div className="pl-2">
      {/* Tab bar */}
      <div className="flex gap-6 border-b border-stone-200">
        {([
          { key: "listings", label: "My Listings", count: myListings.length },
          { key: "claims",   label: "My Claims",   count: myClaims.length },
        ] as const).map(({ key, label, count }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`relative pb-3 pt-3 text-sm font-semibold transition-colors whitespace-nowrap ${
              tab === key ? "text-stone-900" : "text-stone-400 hover:text-stone-700"
            }`}
          >
            {label}
            <span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[11px] font-bold ${
              tab === key ? "bg-stone-900 text-white" : "bg-stone-100 text-stone-500"
            }`}>
              {count}
            </span>
            {/* Underline sized to the button text only */}
            {tab === key && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-stone-900 rounded-full" />
            )}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="pt-4">
        {tab === "listings" ? (
          <MyListings listings={myListings} claims={listingClaims} onPick={onPick} bare />
        ) : (
          <ClaimsList claims={myClaims} listings={myListings} onPickup={onPickup} onReceipt={onReceipt} bare />
        )}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { user, ready } = useAuth();
  const router = useRouter();
  const [myListings, setMyListings] = useState<Listing[]>([]);
  const [myClaims, setMyClaims] = useState<Claim[]>([]);
  const [listingClaims, setListingClaims] = useState<Claim[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!user) return;
    try {
      const [{ items }, { claims: recipientClaims }] = await Promise.all([
        api.myListings(),
        // Recipient is derived from the session server-side — passing an id from
        // the client would let anyone read someone else's claims.
        api.claims(),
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

  // Redirect unauthenticated users to sign in
  useEffect(() => {
    if (ready && !user) router.replace("/signin?redirect=/dashboard");
  }, [ready, user, router]);

  if (!ready || !user) return (
    <div className="py-16 text-center text-stone-400">Loading…</div>
  );

  const claimListings = myListings.filter((l) =>
    myClaims.some((c) => c.listingId === l.id)
  );

  return (
    <div className="py-6 space-y-5">

      {/* ── Greeting ─────────────────────────────────────────── */}
      <h1 className="text-2xl font-black sm:text-3xl">Hi, {firstName(user.name)}</h1>

      {/* ── Tablet/desktop: sidebar + content side by side ───── */}
      <div className="flex flex-col gap-5 md:flex-row md:items-start">

        {/* Left column — full width on mobile, fixed 358px on tablet/desktop */}
        <div className="w-full md:sticky md:top-20 md:w-[358px] shrink-0 space-y-2">
          <div className="relative overflow-hidden rounded-2xl bg-stone-900 p-6 text-white">
            <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full border border-white/5" />
            <div className="pointer-events-none absolute -right-4 -top-4 h-40 w-40 rounded-full border border-white/5" />

            <p className="text-xs font-bold uppercase tracking-widest text-stone-500">Reloved Points</p>
            <p className="mt-1 text-6xl font-black tabular-nums">{user.karmaPoints}</p>

            <div className="mt-8 flex gap-2">
              <Link href="/browse" className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/20 transition-colors">
                Browse
              </Link>
              <Link href="/list" className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-stone-900 hover:bg-stone-100 transition-colors">
                List item
              </Link>
            </div>
          </div>
          <p className="text-[11px] text-stone-400 px-1">Earn 1 Reloved Point for each item you deliver.</p>
        </div>

        {/* Right column — actionable items first, then tabbed summary */}
        <div className="flex-1 min-w-0 space-y-5">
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

              <TabbedActivity
                myListings={myListings}
                listingClaims={listingClaims}
                myClaims={myClaims}
                onPick={reload}
                onPickup={confirmPickup}
                onReceipt={confirmReceipt}
              />
            </>
          )}
        </div>

      </div>
    </div>
  );
}
