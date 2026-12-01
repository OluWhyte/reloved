"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-api";
import { api } from "@/lib/api";
import type { Claim, Listing } from "@/lib/types";
import { useDashboardActions } from "@/components/dash-actions";
import { ClaimsList } from "@/components/ClaimsList";
import { MyListings } from "@/components/MyListings";
import { Card, LinkButton, PageHeader } from "@/components/ui";

export default function DashboardPage() {
  const { user } = useAuth();
  const [listings, setListings] = useState<Listing[]>([]);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!user) return;
    try {
      const [{ items }, { claims }] = await Promise.all([
        api.listings(),
        api.claims({ recipientId: user.id }),
      ]);
      setListings(items.filter((l) => l.donorId === user.id));
      setClaims(claims);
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

  const { payFee, confirmPickup, confirmReceipt } = useDashboardActions(reload);

  if (!user) return (
    <div className="py-16 text-center text-stone-400">
      Sign in first.{" "}
      <a href="/signin" className="font-semibold text-stone-900 underline">Sign in</a>
    </div>
  );

  return (
    <div className="space-y-6 py-6">
      <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
        <PageHeader
          title={`Hi ${user.name}`}
          subtitle={`${user.karmaPoints} karma point${user.karmaPoints !== 1 ? "s" : ""} · Donors earn +1 per confirmed delivery.`}
        />
        <LinkButton href="/list">+ List item</LinkButton>
      </Card>

      {loading ? (
        <div className="py-16 text-center text-stone-400">Loading dashboard…</div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <MyListings listings={listings} claims={claims} onPick={reload} />
          <ClaimsList claims={claims} listings={listings} onPay={payFee} onPickup={confirmPickup} onReceipt={confirmReceipt} />
        </div>
      )}
    </div>
  );
}
