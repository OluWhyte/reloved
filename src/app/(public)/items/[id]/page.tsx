"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-api";
import { api } from "@/lib/api";
import type { Claim, Listing } from "@/lib/types";
import { STORY_LABEL } from "@/lib/brand";
import { Card, Button, LinkButton, Badge, Alert, PageHeader } from "@/components/ui";

export default function ItemPage() {
  return (
    <Suspense fallback={<div className="py-16 text-center text-stone-400">Loading item…</div>}>
      <ItemDetail />
    </Suspense>
  );
}

function ItemDetail() {
  const params = useParams<{ id: string }>();
  const id = params.id as string;
  const { user } = useAuth();
  const router = useRouter();
  const [item, setItem] = useState<Listing | null>(null);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [method, setMethod] = useState<"pickup" | "courier">("pickup");
  const [msg, setMsg] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const reload = useCallback(async () => {
    try {
      const [{ item }, { claims }] = await Promise.all([api.listing(id), api.claims({ listingId: id })]);
      setItem(item);
      setClaims(claims);
    } catch {
      setNotFound(true);
    }
  }, [id]);

  useEffect(() => {
    const t = setTimeout(reload, 0);
    return () => clearTimeout(t);
  }, [reload]);

  const mine = user ? claims.find((c) => c.recipientId === user.id) : undefined;

  if (notFound) return (
    <div className="py-16 text-center text-stone-400">
      Not found.{" "}<Link className="underline" href="/browse">Back to items</Link>
    </div>
  );
  if (!item) return <div className="py-16 text-center text-stone-400">Loading…</div>;

  const wantThis = async () => {
    if (!user) { router.push("/signin"); return; }
    if (item.donorId === user.id) { setMsg("You can't claim your own listing."); return; }
    if (mine) { setMsg("You already applied. Track it in Dashboard."); return; }
    try {
      const { claim, listing } = await api.createClaim({
        listingId: item.id,
        recipientId: user.id,
        recipientName: user.name,
        deliveryMethod: method,
      });
      setItem(listing);
      setClaims((prev) => [...prev, claim]);
      setMsg(claim.status === "locked"
        ? "Locked for you. Track it in your Dashboard."
        : method === "courier"
          ? "Applied. Admin will be in touch to arrange courier once you're selected."
          : "Applied. Donor reviews picks — check your Dashboard for updates.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not apply. Try again.");
    }
  };

  return (
    <div className="py-6">
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Item detail */}
        <div className="space-y-4 lg:col-span-2">
          <Card className="overflow-hidden">
            <div className="grid h-56 place-items-center overflow-hidden bg-gradient-to-br from-stone-100 to-stone-200 text-7xl sm:h-72">
              {item.photos[0] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.photos[0]} alt={item.title} className="h-full w-full object-cover" />
              ) : <span>📦</span>}
            </div>
            <div className="space-y-3 p-5 sm:p-6">
              <div className="flex flex-wrap gap-1.5">
                <Badge variant={item.status === "available" ? "default" : "dark"}>{item.status.replace("_", " ")}</Badge>
                <Badge variant="muted">{item.category}</Badge>
                {item.condition && <Badge variant="muted">{item.condition}</Badge>}
                <Badge variant="muted">{item.selectionMethod === "fcfs" ? "FCFS auto-lock" : "Manual pick"}</Badge>
              </div>
              <PageHeader title={item.title} />
              <p className="text-sm text-stone-500">{item.location} · by {item.donorName}</p>
              <p className="text-stone-700">{item.description}</p>
              <div className="rounded-lg bg-stone-50 p-4 text-sm">
                <div className="font-bold text-stone-900">{STORY_LABEL}</div>
                <div className="mt-1 italic text-stone-600">&ldquo;{item.originStory}&rdquo;</div>
              </div>
              {item.lockedByName && (
                <p className="text-sm font-semibold text-stone-700">Locked for {item.lockedByName}</p>
              )}
            </div>
          </Card>
        </div>

        {/* Claim sidebar */}
        <div className="space-y-4">
          <Card className="space-y-4 p-5">
            <h2 className="font-black text-lg">I Want This</h2>
            {msg && <Alert variant="info">{msg}</Alert>}
            <div className="grid gap-2">
              {(["pickup", "courier"] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setMethod(m)}
                  className={`rounded-lg border p-3 text-left text-sm transition-colors ${
                    method === m ? "border-stone-900 bg-stone-50" : "border-stone-200 hover:border-stone-400"
                  }`}
                >
                  <div className="font-bold">
                    {m === "pickup" ? "Self-Pickup — Free" : "Courier — Coming soon"}
                  </div>
                  <div className="text-stone-500 text-xs mt-0.5">
                    {m === "pickup"
                      ? "You arrange collection from the donor directly."
                      : "We'll get a live courier quote once this feature is ready."}
                  </div>
                </button>
              ))}
            </div>
            {method === "courier" && (
              <p className="rounded-lg bg-stone-100 px-3 py-2 text-xs text-stone-500">
                Courier booking is coming soon. Select self-pickup to claim now, or check back later.
              </p>
            )}
            <Button className="w-full" onClick={wantThis}>I Want This!</Button>
            <LinkButton href="/dashboard" variant="ghost" className="w-full">Track in Dashboard</LinkButton>
          </Card>
        </div>
      </div>
    </div>
  );
}
