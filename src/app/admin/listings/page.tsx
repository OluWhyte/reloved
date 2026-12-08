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

function ListingsContent() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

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

  const filtered = listings.filter((l) => {
    const okQ = !q || l.title.toLowerCase().includes(q.toLowerCase()) || l.donorName.toLowerCase().includes(q.toLowerCase());
    const okStatus = statusFilter === "all" || l.status === statusFilter;
    return okQ && okStatus;
  });

  const SYMBOLS: Record<string, string> = { NGN: "₦", USD: "$", GBP: "£", EUR: "€" };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <PageHeader title="All Listings" subtitle={`${listings.length} total`} />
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
          <option value="available">Available</option>
          <option value="locked">Locked</option>
          <option value="in_transit">In transit</option>
          <option value="delivered">Delivered</option>
        </select>
      </div>

      <Card className="divide-y divide-stone-100">
        {loading && <p className="p-5 text-sm text-stone-400">Loading…</p>}
        {!loading && filtered.length === 0 && (
          <p className="p-5 text-sm text-stone-400">No listings found.</p>
        )}
        {filtered.map((l) => (
          <div key={l.id} className="flex items-center justify-between gap-4 p-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <a href={`/items/${l.id}`} target="_blank" rel="noreferrer"
                  className="font-semibold text-stone-900 truncate hover:underline">
                  {l.title}
                </a>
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
