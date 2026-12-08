"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-api";
import { api } from "@/lib/api";
import type { Claim, Listing } from "@/lib/types";
import { STORY_LABEL } from "@/lib/brand";
import { Card, Button, LinkButton, Badge, Alert, PageHeader } from "@/components/ui";
import PhotoGallery from "@/components/PhotoGallery";

/**
 * The interactive half of an item page.
 *
 * `initialListing` is read on the server by `page.tsx` and handed down so the
 * HTML a crawler (or a WhatsApp link preview) receives already contains the
 * item: title, description, location, condition. Without it the page ships an
 * empty "Loading…" shell and every shared link previews the generic site card.
 */
export default function ItemDetailPage({
  initialListing,
}: {
  initialListing: Listing | null;
}) {
  return (
    <Suspense fallback={<div className="py-16 text-center text-stone-400">Loading item…</div>}>
      <ItemDetail initialListing={initialListing} />
    </Suspense>
  );
}

function DonorPanel({ listingId, claimCount }: { listingId: string; claimCount: number }) {
  return (
    <div className="space-y-3">
      <div className="rounded-none bg-stone-50 px-4 py-3 text-sm text-stone-600">
        <p className="font-semibold text-stone-900">Your listing</p>
        <p className="mt-0.5 text-xs">
          {claimCount === 0
            ? "No claims yet."
            : `${claimCount} claim${claimCount !== 1 ? "s" : ""} so far.`}
        </p>
      </div>
      <LinkButton href={`/dashboard/listings/${listingId}`} className="w-full">
        {claimCount > 0 ? "View claim details" : "View listing"}
      </LinkButton>
    </div>
  );
}

function ClaimAction({ method, setMethod, msg, onClaim }: {
  method: "pickup" | "courier";
  setMethod: (m: "pickup" | "courier") => void;
  msg: string | null;
  onClaim: () => void;
}) {
  return (
    <div className="space-y-3">
      {msg && <Alert variant="info">{msg}</Alert>}
      <div className="flex flex-col gap-2">
        {(["pickup", "courier"] as const).map((m) => (
          <button
            key={m}
            onClick={() => setMethod(m)}
            className={`rounded-none border p-3 text-left text-sm transition-colors ${
              method === m ? "border-stone-900 bg-stone-50" : "border-stone-200 hover:border-stone-400"
            }`}
          >
            <div className="font-bold">
              {m === "pickup" ? "Self-Pickup — Free" : "Paid Delivery — Coming soon"}
            </div>
            <div className="text-stone-500 text-xs mt-0.5">
              {m === "pickup"
                ? "You arrange collection from the donor directly."
                : "We'll arrange paid delivery once this feature is ready."}
            </div>
          </button>
        ))}
      </div>
      {method === "courier" && (
        <p className="text-xs text-stone-400">
          Paid delivery coming soon — select self-pickup to claim now.
        </p>
      )}
      <Button
        className="w-full"
        onClick={onClaim}
        disabled={method === "courier"}
      >
        I Want This!
      </Button>
    </div>
  );
}

function ItemDetail({ initialListing }: { initialListing: Listing | null }) {
  const params = useParams<{ id: string }>();
  const id = params.id as string;
  const { user } = useAuth();
  const router = useRouter();
  const [item, setItem] = useState<Listing | null>(initialListing);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [method, setMethod] = useState<"pickup" | "courier">("pickup");
  const [msg, setMsg] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);

  const reload = useCallback(async () => {
    try {
      const { item } = await api.listing(id);
      setItem(item);
      // Only fetch claims if signed in — the endpoint requires auth
      if (user) {
        const { claims } = await api.claims({ listingId: id });
        setClaims(claims);
      }
    } catch {
      setNotFound(true);
    }
  }, [id, user]);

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

  // Non-available item — show notice to public (donor can still see their own item)
  if (item.status !== "available" && !(user && item.donorId === user.id)) {
    const isDelivered = item.status === "delivered";
    return (
      <div className="py-24 text-center space-y-4">
        <div className="text-5xl">{isDelivered ? "✓" : "🔒"}</div>
        <h2 className="text-xl font-black text-stone-900">
          {isDelivered ? "This item is no longer available" : "This item has been claimed"}
        </h2>
        <p className="text-sm text-stone-500">
          {isDelivered
            ? "It has already been delivered to its new owner."
            : "Someone got here first. Check back — admin may release it if the claim falls through."}
        </p>
        <Link href="/browse" className="inline-block text-sm font-semibold text-stone-900 underline">
          Browse other items →
        </Link>
      </div>
    );
  }

  const wantThis = async () => {
    if (!user) {
      router.push(`/signin?redirect=/items/${item.id}`);
      return;
    }
    if (item.donorId === user.id) { setMsg("You can't claim your own listing."); return; }
    if (mine) { setMsg("You already applied. Track it in Dashboard."); return; }
    try {
      // Recipient identity comes from the session on the server — never from
      // the body, or anyone could claim on someone else's behalf.
      const { claim, listing } = await api.createClaim({
        listingId: item.id,
        deliveryMethod: method,
      });
      setItem(listing);
      setClaims((prev) => [...prev, claim]);
      setMsg(claim.status === "locked"
        ? "Locked for you. Track it in your Dashboard."
        : method === "courier"
          ? "Applied. Admin will be in touch to arrange delivery once you're selected."
          : "Applied. Donor reviews picks — check your Dashboard for updates.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not apply. Try again.");
    }
  };

  return (
    <div className="py-6">
      <div className="grid gap-6 md:grid-cols-3">

        {/* Item detail */}
        <div className="space-y-4 md:col-span-2">
          <Card className="overflow-hidden">
            <PhotoGallery photos={item.photos} title={item.title} />
            <div className="space-y-3 p-5 sm:p-6">
              {/* Badges row */}
              <div className="flex flex-wrap gap-1.5">
                {item.status !== "available" && (
                  <Badge variant="dark">{item.status.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase())}</Badge>
                )}
                <Badge variant="muted">
                  {item.selectionMethod === "fcfs" ? "The first person to claim this item gets it" : "The donor will choose who receives this item"}
                </Badge>
              </div>

              <PageHeader title={item.title} />

              {/* Location + condition on same line, condition pinned right */}
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm text-stone-500">{item.location}</p>
                {item.condition && <span className="shrink-0 text-sm text-stone-400">{item.condition}</span>}
              </div>

              <p className="text-xs text-stone-400">Listed by {item.donorName}</p>

              <p className="text-stone-700">{item.description}</p>
              {item.originStory && (
                <div className="rounded-lg bg-stone-50 p-4 text-sm">
                  <div className="font-bold text-stone-900">{STORY_LABEL}</div>
                  <div className="mt-1 italic text-stone-600">&ldquo;{item.originStory}&rdquo;</div>
                </div>
              )}
              {item.lockedByName && (
                <p className="text-sm font-semibold text-stone-700">Locked for {item.lockedByName}</p>
              )}

              {/* Claim action — inline on mobile, hidden on desktop (shown in sidebar) */}
              <div className="border-t border-stone-100 pt-4 md:hidden">
                {user && item.donorId === user.id ? (
                  <DonorPanel listingId={item.id} claimCount={claims.length} />
                ) : (
                  <ClaimAction
                    method={method}
                    setMethod={setMethod}
                    msg={msg}
                    onClaim={wantThis}
                  />
                )}
              </div>
            </div>
          </Card>
        </div>

        {/* Claim sidebar — desktop only */}
        <div className="hidden md:block space-y-4">
          <Card className="space-y-4 p-5">
            {user && item.donorId === user.id ? (
              <DonorPanel listingId={item.id} claimCount={claims.length} />
            ) : (
              <>
                <h2 className="font-black text-lg">I Want This</h2>
                <ClaimAction
                  method={method}
                  setMethod={setMethod}
                  msg={msg}
                  onClaim={wantThis}
                />
              </>
            )}
          </Card>
        </div>

      </div>
    </div>
  );
}
