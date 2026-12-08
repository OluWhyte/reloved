"use client";

import { useCallback, useEffect, useState } from "react";
import AdminGuard from "@/app/admin/AdminGuard";
import { Card, Button, Badge, PageHeader } from "@/components/ui";

type Listing = {
  id: string;
  title: string;
  /** Absent for guest listings (listed without an account). */
  donorId?: string;
  donorName: string;
  /** Admin-only: guest contact details and the handover code. */
  donorPhone?: string;
  donorEmail?: string;
  deliveryCode?: string;
  category: string;
  status: string;
  needsReview: boolean;
  estimatedValue: number;
  valueCurrency: string;
  createdAt: string;
};

/** A guest submission behind a quoted provenance code. */
type SubmissionRow = {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
  reviewedByName: string | null;
  promotedListingId: string | null;
};

type PendingRow = {
  id: string;
  title: string;
  donorName: string;
  donorPhone: string;
  status: string;
  createdAt: string;
};

const shortDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-NG", {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });

function ListingsContent() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [busy, setBusy] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [codeBusy, setCodeBusy] = useState(false);
  /** Set only after a code lookup, so the panel never shows stale results. */
  const [provenance, setProvenance] = useState<{
    submissions: SubmissionRow[];
    pending: PendingRow[];
  } | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/listings", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setListings(data.listings ?? []);
      }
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

  /**
   * Take down / restore. `needs_review = true` is the only "off switch" this
   * schema has: it hides the item from every public read without deleting
   * anything, and it lands the item back in the Review Queue. A delete is not
   * an option — the database refuses to remove a delivered handover, and an
   * approved guest listing is exactly the thing an admin might need to undo.
   */
  const setReviewFlag = async (listing: Listing) => {
    const action = listing.needsReview ? "restore" : "quarantine";
    const message = listing.needsReview
      ? "Put this listing back on the public site?"
      : "Take this listing down? It disappears from the public site and reappears in the Review Queue. Nothing is deleted, and you can restore it here.";
    if (!confirm(message)) return;

    setBusy(listing.id);
    try {
      const res = await fetch("/api/admin/listings", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: listing.id, action }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        alert(
          data.error ??
            `${action === "restore" ? "Restore" : "Take down"} failed (HTTP ${res.status}).`
        );
      }
      await reload();
    } catch {
      alert("Network error — nothing was changed. Try again.");
    } finally {
      setBusy(null);
    }
  };

  /**
   * Provenance lookup. A guest is shown a 6-digit code when they submit and is
   * told to quote it if they ever need to prove the item was theirs, so the
   * team has to be able to type it in and see: the submission, whether anyone
   * reviewed it, and — if so — *which admin* and when. That is also the only
   * way to answer "did I approve this, or did it publish itself?".
   *
   * `/admin/listings?code=482913` works too, so a code can be pasted as a link.
   */
  const lookupCode = useCallback(async (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) {
      setProvenance(null);
      await reload();
      return;
    }
    setCodeBusy(true);
    try {
      const res = await fetch(`/api/admin/listings?code=${encodeURIComponent(trimmed)}`, {
        credentials: "include",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        alert(data.error ?? `Lookup failed (HTTP ${res.status}).`);
        return;
      }
      const data = await res.json();
      setListings(data.listings ?? []);
      setProvenance({
        submissions: data.submissions ?? [],
        pending: data.pendingSubmissions ?? [],
      });
    } catch {
      alert("Network error — nothing was looked up. Try again.");
    } finally {
      setCodeBusy(false);
    }
  }, [reload]);

  // A code in the URL is a shared link: run the lookup on load.
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("code")?.trim();
    if (!fromUrl) return;
    // Deferred to the next tick: the effect body itself must not set state
    // synchronously (react-hooks/set-state-in-effect).
    const t = setTimeout(() => {
      setCode(fromUrl);
      lookupCode(fromUrl);
    }, 0);
    return () => clearTimeout(t);
  }, [lookupCode]);

  const filtered = listings.filter((l) => {
    const okQ = !q || l.title.toLowerCase().includes(q.toLowerCase()) || l.donorName.toLowerCase().includes(q.toLowerCase());
    const okStatus =
      statusFilter === "all"
        ? true
        : statusFilter === "flagged"
          ? l.needsReview
          : l.status === statusFilter;
    return okQ && okStatus;
  });

  const flaggedCount = listings.filter((l) => l.needsReview).length;

  const SYMBOLS: Record<string, string> = { NGN: "₦", USD: "$", GBP: "£", EUR: "€" };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <PageHeader
          title="All Listings"
          subtitle={`${listings.length} total${flaggedCount > 0 ? ` · ${flaggedCount} awaiting review` : ""}`}
        />
        <Button variant="ghost" size="sm" onClick={reload} disabled={loading}>Refresh</Button>
      </div>

      <div className="flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by title or donor…"
          className="flex-1 rounded-none border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-900 focus:outline-none"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-none border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-900 focus:outline-none"
        >
          <option value="all">All statuses</option>
          <option value="flagged">Awaiting review ({flaggedCount})</option>
          <option value="available">Available</option>
          <option value="locked">Locked</option>
          <option value="in_transit">In transit</option>
          <option value="delivered">Delivered</option>
        </select>
      </div>

      {/* Provenance lookup: "the person who listed this is on the phone, is it
          theirs?" — and "who approved it?". */}
      <div className="flex gap-2">
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
          onKeyDown={(e) => { if (e.key === "Enter") lookupCode(code); }}
          inputMode="numeric"
          placeholder="Guest code, e.g. 482913"
          aria-label="Guest provenance code"
          className="w-40 rounded-none border border-stone-300 bg-white px-3 py-2 font-mono text-sm tracking-widest focus:border-stone-900 focus:outline-none"
        />
        <Button size="sm" onClick={() => lookupCode(code)} disabled={codeBusy}>
          {codeBusy ? "Looking up…" : "Look up code"}
        </Button>
        {provenance && (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => { setCode(""); setProvenance(null); reload(); }}
          >
            Clear
          </Button>
        )}
      </div>

      {provenance && (
        <Card className="p-5 space-y-3">
          <h2 className="font-black">Submission for code {code}</h2>

          {provenance.submissions.length === 0 && provenance.pending.length === 0 && (
            <p className="text-sm text-stone-500">
              No guest submission has that code. Signed-in donors have no provenance code — their
              handover code is on the listing itself.
            </p>
          )}

          {provenance.submissions.map((s) => (
            <div key={s.id} className="rounded-lg border border-stone-200 p-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-stone-900 break-words">{s.title}</p>
                <Badge variant={s.status === "promoted" ? "default" : "muted"}>{s.status}</Badge>
              </div>
              <p className="text-xs text-stone-500">Submitted {shortDateTime(s.createdAt)}</p>
              {s.reviewedAt ? (
                <p className="text-xs text-stone-700">
                  {/* The audit answer. Nothing in the app publishes a guest
                      submission without this being set by the approving admin. */}
                  <span className="font-semibold">
                    {s.status === "promoted" ? "Approved" : "Reviewed"}
                  </span>{" "}
                  by {s.reviewedByName ?? "an admin"} on {shortDateTime(s.reviewedAt)}
                </p>
              ) : (
                <p className="text-xs font-semibold text-amber-700">
                  Not reviewed yet — nobody has approved or rejected this.
                </p>
              )}
            </div>
          ))}

          {provenance.pending.map((p) => (
            <div key={p.id} className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-1">
              <p className="font-semibold text-stone-900 break-words">{p.title}</p>
              <p className="text-xs text-stone-600">
                Waiting in the Review Queue · {p.donorName} · {p.donorPhone || "no phone"} ·
                submitted {shortDateTime(p.createdAt)}
              </p>
              <p className="text-xs text-amber-800">
                It is not public. Approve or reject it from the Review Queue.
              </p>
            </div>
          ))}
        </Card>
      )}

      <Card className="divide-y divide-stone-100">
        {loading && <p className="p-5 text-sm text-stone-400">Loading…</p>}
        {!loading && filtered.length === 0 && (
          <p className="p-5 text-sm text-stone-400">No listings found.</p>
        )}
        {filtered.map((l) => (
          <div key={l.id} className="flex items-center justify-between gap-4 p-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                {/* A quarantined listing 404s on the public item page (it is
                    hidden from every public read), so it is not a link. */}
                {l.needsReview ? (
                  <span className="font-semibold text-stone-900 truncate">{l.title}</span>
                ) : (
                  <a href={`/items/${l.id}`} target="_blank" rel="noreferrer"
                    className="font-semibold text-stone-900 truncate hover:underline">
                    {l.title}
                  </a>
                )}
                {l.needsReview && <Badge variant="dark">Review</Badge>}
              </div>
              <p className="text-xs text-stone-400">
                {l.donorName}
                {!l.donorId && " · guest"}
                {!l.donorId && l.donorPhone ? ` · ${l.donorPhone}` : ""}
                {" · "}
                {l.category}
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0 text-right">
              <p className="text-xs font-semibold text-stone-700">
                {SYMBOLS[l.valueCurrency] ?? l.valueCurrency}{l.estimatedValue.toLocaleString()}
              </p>
              <Badge variant={l.status === "available" ? "default" : "muted"}>
                {l.status.replace(/_/g, " ")}
              </Badge>
              <Button
                size="sm"
                variant={l.needsReview ? "dark" : "ghost"}
                onClick={() => setReviewFlag(l)}
                disabled={busy === l.id}
              >
                {busy === l.id ? "…" : l.needsReview ? "Restore" : "Take down"}
              </Button>
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}

export default function AdminListingsPage() {
  return <AdminGuard><ListingsContent /></AdminGuard>;
}
