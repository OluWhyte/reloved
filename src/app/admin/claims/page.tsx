"use client";

import { useCallback, useEffect, useState } from "react";
import AdminGuard from "@/app/admin/AdminGuard";
import { Card, Button, PageHeader, Badge, Input, Textarea } from "@/components/ui";

type AdminClaim = {
  id: string;
  listingId: string;
  listingTitle: string;
  listingLocation: string;
  listingStatus: string;
  donorName: string;
  donorPhone: string;
  /** The 6-digit code the recipient types to close the handover. */
  handoverCode: string;
  recipientName: string;
  recipientPhone: string;
  deliveryMethod: string;
  status: string;
  isChosen: boolean;
  arrangedDate: string | null;
  adminNotes: string;
  createdAt: string;
  storyId: string | null;
};

function ClaimsContent() {
  const [claims, setClaims] = useState<AdminClaim[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "new" | "arranged" | "overdue" | "intransit" | "completed">("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/claims", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setClaims(data.claims ?? []);
      }
    } catch {
      setClaims([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // Deferred to the next tick: the effect body itself must not set state
  // synchronously (react-hooks/set-state-in-effect).
  useEffect(() => {
    const t = setTimeout(reload, 0);
    return () => clearTimeout(t);
  }, [reload]);

  const startEdit = (claim: AdminClaim) => {
    setEditingId(claim.id);
    setEditDate(claim.arrangedDate ?? "");
    setEditNotes(claim.adminNotes ?? "");
  };

  const saveEdit = async (claimId: string) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/claims/${claimId}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          // Empty input = "no date": the API accepts null and stores NULL.
          arrangedDate: editDate || null,
          adminNotes: editNotes,
        }),
      });
      // Silently closing the editor on a rejected save leaves the admin
      // believing a date was stored when nothing was written.
      if (!res.ok) {
        const { error } = await res.json().catch(() => ({ error: "Could not save these details" }));
        alert(error);
        return;
      }
      setEditingId(null);
      reload();
    } catch {
      alert("Network error — nothing was saved. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const releaseBack = async (claimId: string) => {
    if (!confirm("Release this item back to available? This cannot be undone.")) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/claims/${claimId}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ releaseBack: true }),
      });
      if (!res.ok) {
        const { error } = await res.json().catch(() => ({ error: "Could not release this item" }));
        alert(error);
      }
      reload();
    } catch {
      // ignore
    } finally {
      setSaving(false);
    }
  };

  const markDelivered = async (claimId: string) => {
    if (!confirm("Mark this claim as delivered?")) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/claims/${claimId}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markDelivered: true }),
      });
      if (!res.ok) {
        const { error } = await res.json().catch(() => ({ error: "Could not mark this claim delivered" }));
        alert(error);
      }
      reload();
    } catch {
      // ignore
    } finally {
      setSaving(false);
    }
  };

  // Group claims by status category
  const today = new Date().toISOString().split("T")[0];
  const newClaims = claims.filter((c) => c.status === "locked" && !c.arrangedDate);
  // A handover that already happened is not "arranged" and cannot be overdue,
  // whatever date was once booked for it.
  const isClosed = (status: string) => ["delivered", "story_shared"].includes(status);
  const arrangedClaims = claims.filter(
    (c) => c.arrangedDate && c.arrangedDate >= today && !["delivered", "in_transit"].includes(c.status)
  );
  const overdueClaims = claims.filter(
    (c) => c.arrangedDate && c.arrangedDate < today && !["delivered", "in_transit"].includes(c.status)
  );
  const completedClaims = claims.filter((c) => c.status === "delivered");
  // Dispatched items are the ones admin is actively shepherding, so they get
  // their own bucket — they used to fall between "arranged" and "completed".
  const inTransitClaims = claims.filter((c) => c.status === "in_transit");
  // A handover is open until it is delivered: these are the states where
  // "release back" and "mark delivered" actually make sense.
  const OPEN_STATUSES = ["locked", "paid", "pickup_confirmed", "in_transit"];

  const filtered =
    filter === "new" ? newClaims :
    filter === "arranged" ? arrangedClaims :
    filter === "overdue" ? overdueClaims :
    filter === "intransit" ? inTransitClaims :
    filter === "completed" ? completedClaims :
    claims;

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader
        title="Claims Management"
        subtitle="Coordinate handovers between donors and recipients"
      />

      {/* Filter dropdown */}
      <div className="flex items-center gap-3">
        <select
          value={filter}
          onChange={(e) => setFilter(e.target.value as typeof filter)}
          className="rounded-none border border-stone-300 bg-white px-3 py-2 text-sm font-semibold text-stone-700 focus:border-stone-900 focus:outline-none"
        >
          <option value="all">All ({claims.length})</option>
          <option value="new">New ({newClaims.length})</option>
          <option value="arranged">Arranged ({arrangedClaims.length})</option>
          <option value="overdue">Overdue ({overdueClaims.length})</option>
          <option value="intransit">In transit ({inTransitClaims.length})</option>
          <option value="completed">Completed ({completedClaims.length})</option>
        </select>
        {filter !== "all" && (
          <button
            onClick={() => setFilter("all")}
            className="text-xs text-stone-400 underline hover:text-stone-700"
          >
            Clear
          </button>
        )}
      </div>

      {/* Claims list */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-black">Claims ({filtered.length})</h2>
          <Button variant="ghost" size="sm" onClick={reload} disabled={loading}>
            Refresh
          </Button>
        </div>

        {loading && <p className="text-sm text-stone-500">Loading claims…</p>}

        {!loading && filtered.length === 0 && (
          <p className="text-sm text-stone-400">No claims in this category.</p>
        )}

        {filtered.map((claim) => {
          const isExpanded = expandedId === claim.id;
          const isEditing = editingId === claim.id;
          const isOverdue = !!claim.arrangedDate && claim.arrangedDate < today && !isClosed(claim.status);
          const isDelivered = claim.status === "delivered";
          const hasStory = !!claim.storyId;

          return (
            <div
              key={claim.id}
              className={`rounded-xl border p-4 space-y-3 ${
                isOverdue ? "border-red-300 bg-red-50" : "border-stone-200"
              }`}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-stone-900 break-words">{claim.listingTitle}</div>
                  <div className="text-xs text-stone-500 mt-0.5">
                    {claim.recipientName} → {claim.donorName}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {isOverdue && <Badge variant="dark">Overdue</Badge>}
                  {isDelivered && hasStory && <Badge variant="default">✓ Story shared</Badge>}
                  {isDelivered && !hasStory && <Badge variant="muted">No story yet</Badge>}
                  <Badge>{claim.status}</Badge>
                </div>
              </div>

              {/* Quick info */}
              <div className="grid grid-cols-2 gap-2 text-xs text-stone-600">
                <div>
                  <span className="font-semibold">Delivery:</span> {claim.deliveryMethod}
                </div>
                {claim.arrangedDate && (
                  <div className="col-span-2">
                    <span className="font-semibold">Arranged for:</span> {claim.arrangedDate}
                  </div>
                )}
              </div>

              {/* Expand/collapse toggle */}
              <button
                onClick={() => setExpandedId(isExpanded ? null : claim.id)}
                className="text-xs font-semibold text-stone-600 hover:text-stone-900"
              >
                {isExpanded ? "Hide details ▲" : "Show details ▼"}
              </button>

              {/* Expanded details */}
              {isExpanded && (
                <div className="space-y-3 border-t border-stone-200 pt-3">
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-stone-400">Recipient</p>
                      <p className="font-semibold">{claim.recipientName}</p>
                      <p className="text-stone-600">{claim.recipientPhone || "No phone"}</p>
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-stone-400">Donor</p>
                      <p className="font-semibold">{claim.donorName}</p>
                      <p className="text-stone-600">{claim.donorPhone || "No phone"}</p>
                    </div>
                  </div>

                  {/* The handover code is what closes this claim, and the ops
                      team is the only party who can read it for a guest
                      donation. Reading it out is the difference between a
                      verified handover and marking it delivered on trust. */}
                  {claim.handoverCode && !isDelivered && (
                    <div className="rounded-lg bg-stone-900 p-3 text-white">
                      <p className="text-xs font-bold uppercase tracking-widest text-stone-400">
                        Handover code
                      </p>
                      <p className="font-mono text-xl font-black tracking-[0.3em]">
                        {claim.handoverCode}
                      </p>
                      <p className="text-xs text-stone-300">
                        The recipient types this into <span className="font-semibold">Confirm receipt</span>.
                        Read it to them at the handover — especially for a guest donation, where
                        the donor has no dashboard to show it on. It is also the token a donor can
                        quote later to prove a listing was theirs.
                      </p>
                    </div>
                  )}
                  {!claim.handoverCode && !isDelivered && (
                    <p className="rounded-lg bg-stone-50 p-3 text-xs text-stone-600">
                      No handover code on file, so the recipient cannot close this one —
                      they will be told to ask you. Confirm the item went out, then mark it delivered.
                    </p>
                  )}

                  {isDelivered && !hasStory && (
                    <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-900">
                      <p className="font-semibold mb-1">⚠️ Recipient hasn&rsquo;t shared a story yet</p>
                      <p className="text-xs text-amber-700">
                        Encourage them to share their thank-you story on the Impact Wall.
                      </p>
                    </div>
                  )}

                  {isEditing ? (
                    <div className="space-y-3 rounded-lg bg-stone-50 p-3">
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          Arranged handover date
                        </label>
                        <Input
                          type="date"
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          Admin notes
                        </label>
                        <Textarea
                          className="min-h-20"
                          placeholder="Notes from calls, coordination details, special instructions…"
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                        />
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => saveEdit(claim.id)} disabled={saving}>
                          {saving ? "Saving…" : "Save"}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {claim.adminNotes && (
                        <div className="rounded-lg bg-stone-50 p-3 text-sm text-stone-700">
                          <p className="text-xs font-bold uppercase tracking-wide text-stone-400 mb-1">
                            Admin notes
                          </p>
                          {claim.adminNotes}
                        </div>
                      )}
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="ghost" onClick={() => startEdit(claim)}>
                          {claim.arrangedDate || claim.adminNotes ? "Edit coordination" : "Set arranged date"}
                        </Button>
                        {OPEN_STATUSES.includes(claim.status) && (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => releaseBack(claim.id)}
                              disabled={saving}
                            >
                              Release back to available
                            </Button>
                            <Button
                              size="sm"
                              onClick={() => markDelivered(claim.id)}
                              disabled={saving}
                            >
                              Mark as delivered
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </Card>
    </div>
  );
}

export default function AdminClaimsPage() {
  return (
    <AdminGuard>
      <ClaimsContent />
    </AdminGuard>
  );
}
