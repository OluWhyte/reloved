"use client";

import { useState } from "react";
import type { Claim, Listing } from "@/lib/types";
import { api } from "@/lib/api";
import { Card, Button, Badge, Textarea, Alert } from "@/components/ui";

// ── Status helpers ────────────────────────────────────────────────────────────

const STATUS_LABEL: Record<string, string> = {
  pending:          "Waiting for donor",
  locked:           "Locked — admin coordinating",
  paid:             "Paid — admin coordinating",
  pickup_confirmed: "Pickup confirmed",
  in_transit:       "In transit",
  delivered:        "Delivered ✓",
};

function statusLabel(c: Claim): string {
  if (c.status === "locked" && c.arrangedDate) return `Handover on ${formatDate(c.arrangedDate)}`;
  return STATUS_LABEL[c.status] ?? c.status.replace(/_/g, " ");
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
}

// ── Story form ────────────────────────────────────────────────────────────────

function StoryForm({ claimId, onDone }: { claimId: string; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) { setErr("Write a short thank-you note first."); return; }
    setErr(null);
    setBusy(true);
    try {
      await api.createStory({ claimId, note: note.trim() });
      setDone(true);
      onDone();
    } catch (err) {
      setErr(err instanceof Error ? err.message : "Could not post story.");
    } finally {
      setBusy(false);
    }
  };

  if (done) return (
    <div className="rounded-lg bg-stone-50 px-3 py-2 text-sm text-stone-600">
      ✓ Thank-you story shared on the Impact Wall.
    </div>
  );

  return (
    <form onSubmit={submit} className="space-y-2 rounded-lg border border-stone-200 p-3">
      <p className="text-xs font-semibold text-stone-700">Share a thank-you story on the Impact Wall</p>
      {err && <Alert>{err}</Alert>}
      <Textarea
        className="min-h-20 text-sm"
        placeholder="How did this item help you? e.g. The sofa is perfect for our new home…"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <Button size="sm" type="submit" disabled={busy}>
        {busy ? "Posting…" : "Post story"}
      </Button>
    </form>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export function ClaimsList({ claims, listings, onPickup, onReceipt }: {
  claims: Claim[];
  listings: Listing[];
  onPickup: (c: Claim) => void;
  onReceipt: (c: Claim) => void;
}) {
  const [open, setOpen] = useState(false);
  const [sharingId, setSharingId] = useState<string | null>(null);

  const active    = claims.filter((c) => c.status !== "delivered");
  const delivered = claims.filter((c) => c.status === "delivered");

  return (
    <Card>
      {/* Summary header — always visible, click to expand */}
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-4 p-5 text-left"
      >
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-stone-400">My claims</p>
          <p className="mt-1 text-3xl font-black text-stone-900">{claims.length}</p>
        </div>
        <svg
          className={`h-5 w-5 shrink-0 text-stone-400 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
          fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Detail panel */}
      {open && (
        <div className="space-y-3 border-t border-stone-100 px-5 pb-5 pt-4">
          {claims.length === 0 && (
            <p className="text-sm text-stone-400">No claims yet.</p>
          )}

          {/* Active claims */}
          {active.map((c) => {
            const l = listings.find((x) => x.id === c.listingId);
            return (
              <div key={c.id} className="rounded-lg border border-stone-200 p-3 text-sm space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-bold break-words">{l?.title ?? "Item"}</span>
                  <Badge variant="muted">{c.deliveryMethod}</Badge>
                </div>

                <p className="text-xs text-stone-500">{statusLabel(c)}</p>

                {c.adminNotes && (
                  <div className="rounded-md bg-stone-50 px-3 py-2 text-xs text-stone-600">
                    <span className="font-semibold">Note from admin: </span>{c.adminNotes}
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {c.deliveryMethod === "pickup" && (c.status === "pending" || c.status === "locked") && (
                    <Button size="sm" variant="dark" onClick={() => onPickup(c)}>Confirm pickup</Button>
                  )}
                  {["pickup_confirmed", "in_transit", "locked"].includes(c.status) && (
                    <Button size="sm" onClick={() => onReceipt(c)}>Confirm receipt</Button>
                  )}
                </div>
              </div>
            );
          })}

          {/* Delivered claims */}
          {delivered.length > 0 && (
            <>
              <p className="pt-2 text-xs font-bold uppercase tracking-widest text-stone-400">
                Delivered
              </p>
              {delivered.map((c) => {
                const l = listings.find((x) => x.id === c.listingId);
                const isSharing = sharingId === c.id;
                return (
                  <div
                    key={c.id}
                    className="rounded-lg border border-stone-200 bg-stone-50 p-3 text-sm space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-bold break-words">{l?.title ?? "Item"}</span>
                      <Badge variant="default">Delivered ✓</Badge>
                    </div>
                    <p className="text-xs text-stone-500">
                      {c.arrangedDate ? `Received on ${formatDate(c.arrangedDate)}` : "Received"}
                    </p>
                    {!isSharing && (
                      <Button size="sm" variant="ghost" onClick={() => setSharingId(c.id)}>
                        Share thank-you story →
                      </Button>
                    )}
                    {isSharing && (
                      <StoryForm claimId={c.id} onDone={() => setSharingId(null)} />
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>
      )}
    </Card>
  );
}
