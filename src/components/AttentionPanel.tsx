"use client";

import { useState } from "react";
import Link from "next/link";
import type { Claim, Listing } from "@/lib/types";
import { api } from "@/lib/api";
import { Button, Badge, Textarea, Alert } from "@/components/ui";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-NG", {
    day: "numeric", month: "short", year: "numeric",
  });
}

// ── Inline story form ─────────────────────────────────────────────────────────

function InlineStoryForm({ claimId, onDone }: { claimId: string; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) { setErr("Write a short note first."); return; }
    setErr(null);
    setBusy(true);
    try {
      await api.createStory({ claimId, note: note.trim() });
      onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not post story.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-2 space-y-2">
      {err && <Alert>{err}</Alert>}
      <Textarea
        className="min-h-16 text-sm"
        placeholder="How did this item help you?"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="flex gap-2">
        <Button size="sm" type="submit" disabled={busy}>
          {busy ? "Posting…" : "Post story"}
        </Button>
        <Button size="sm" variant="ghost" type="button" onClick={onDone}>
          Later
        </Button>
      </div>
    </form>
  );
}

// ── Item types ────────────────────────────────────────────────────────────────

type AttentionItem =
  | { kind: "pick_recipient"; listing: Listing; claims: Claim[] }
  | { kind: "story_needed";   claim: Claim; listingTitle: string }
  | { kind: "handover_soon";  claim: Claim; listingTitle: string };

// ── Main component ────────────────────────────────────────────────────────────

export function AttentionPanel({
  myListings,
  listingClaims,
  myClaims,
  claimListings,
  onAction,
}: {
  myListings: Listing[];
  listingClaims: Claim[];
  myClaims: Claim[];
  claimListings: Listing[];
  onAction: () => void;
}) {
  const [sharingClaimId, setSharingClaimId] = useState<string | null>(null);
  const [pickedListingId, setPickedListingId] = useState<string | null>(null);

  // Build the attention list
  const items: AttentionItem[] = [];

  // Donor: listings with pending applicants waiting to be chosen (manual only)
  for (const l of myListings) {
    if (l.status !== "available" || l.selectionMethod !== "manual") continue;
    const pending = listingClaims.filter(
      (c) => c.listingId === l.id && c.status === "pending"
    );
    if (pending.length > 0) {
      items.push({ kind: "pick_recipient", listing: l, claims: pending });
    }
  }

  // Recipient: delivered claims with no story yet
  for (const c of myClaims) {
    if (c.status !== "delivered") continue;
    const title = claimListings.find((l) => l.id === c.listingId)?.title ?? "Item";
    items.push({ kind: "story_needed", claim: c, listingTitle: title });
  }

  // Recipient: upcoming handover date (within next 7 days)
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const in7 = new Date(today);
  in7.setDate(today.getDate() + 7);

  for (const c of myClaims) {
    if (!c.arrangedDate || c.status === "delivered") continue;
    const d = new Date(c.arrangedDate);
    if (d >= today && d <= in7) {
      const title = claimListings.find((l) => l.id === c.listingId)?.title ?? "Item";
      items.push({ kind: "handover_soon", claim: c, listingTitle: title });
    }
  }

  if (items.length === 0) return null;

  const pick = async (claimId: string, listingId: string) => {
    try { await api.claimAction(claimId, "choose"); } catch { /* ignore */ }
    setPickedListingId(listingId);
    onAction();
  };

  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 space-y-4">
      <p className="text-xs font-bold uppercase tracking-widest text-amber-700">
        Needs your attention
      </p>

      <div className="space-y-3">
        {items.map((item, i) => {
          if (item.kind === "pick_recipient") {
            const alreadyPicked = pickedListingId === item.listing.id;
            return (
              <div key={`pick-${item.listing.id}`} className="rounded-lg bg-white border border-amber-100 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm text-stone-900 break-words">
                      {item.listing.title}
                    </p>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {item.claims.length} applicant{item.claims.length !== 1 ? "s" : ""} waiting — pick who gets it
                    </p>
                  </div>
                  <Badge variant="dark">Pick recipient</Badge>
                </div>

                {!alreadyPicked && (
                  <div className="space-y-1.5">
                    {item.claims.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between gap-2 rounded-lg bg-stone-50 px-3 py-2 text-xs"
                      >
                        <span className="text-stone-700 font-medium break-words">
                          {c.recipientName}
                          <span className="font-normal text-stone-400"> · {c.deliveryMethod}</span>
                        </span>
                        <Button size="sm" onClick={() => pick(c.id, item.listing.id)}>
                          Choose
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                {alreadyPicked && (
                  <p className="text-xs text-stone-500">✓ Recipient chosen — admin will be in touch.</p>
                )}
              </div>
            );
          }

          if (item.kind === "story_needed") {
            const isSharing = sharingClaimId === item.claim.id;
            return (
              <div key={`story-${item.claim.id}`} className="rounded-lg bg-white border border-amber-100 p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm text-stone-900 break-words">
                      {item.listingTitle}
                    </p>
                    <p className="text-xs text-stone-500 mt-0.5">
                      You received this — share a quick thank-you on the Impact Wall
                    </p>
                  </div>
                  <Badge>Share story</Badge>
                </div>

                {!isSharing && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setSharingClaimId(item.claim.id)}
                  >
                    Write thank-you →
                  </Button>
                )}

                {isSharing && (
                  <InlineStoryForm
                    claimId={item.claim.id}
                    onDone={() => { setSharingClaimId(null); onAction(); }}
                  />
                )}
              </div>
            );
          }

          if (item.kind === "handover_soon") {
            return (
              <div key={`handover-${item.claim.id}-${i}`} className="rounded-lg bg-white border border-amber-100 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm text-stone-900 break-words">
                      {item.listingTitle}
                    </p>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Handover on <span className="font-semibold text-stone-700">{formatDate(item.claim.arrangedDate!)}</span>
                      {" — make sure you're available"}
                    </p>
                  </div>
                  <Badge variant="muted">Upcoming</Badge>
                </div>
              </div>
            );
          }

          return null;
        })}
      </div>
    </div>
  );
}
