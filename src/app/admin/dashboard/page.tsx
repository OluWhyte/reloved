"use client";

import { useEffect, useState } from "react";
import AdminGuard from "@/app/admin/AdminGuard";
import { Card, PageHeader } from "@/components/ui";

type Stats = {
  listings: number;
  claims: number;
  users: number;
  delivered: number;
  stories: number;
  newClaims: number;
  overdue: number;
  pendingReview: number;
  totalValue: Record<string, number>;
  claimedValue: Record<string, number>;
  availableValue: Record<string, number>;
};

function formatValue(map: Record<string, number>): string {
  const SYMBOLS: Record<string, string> = {
    NGN: "₦", USD: "$", GBP: "£", EUR: "€", GHS: "₵", KES: "KSh", ZAR: "R",
  };
  const parts = Object.entries(map)
    .filter(([, v]) => v > 0)
    .map(([c, v]) => `${SYMBOLS[c] ?? c}${v.toLocaleString()}`);
  return parts.length > 0 ? parts.join(" · ") : "—";
}

function DashboardContent() {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    fetch("/api/admin/stats", { credentials: "include" })
      .then((r) => r.ok ? r.json() : null)
      .then((data) => { if (data) setStats(data); })
      .catch(() => {});
  }, []);

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title="Admin Dashboard" subtitle="Reloved operations panel" />

      {stats && (
        <div className="space-y-3">
          {(stats.newClaims > 0 || stats.overdue > 0 || stats.pendingReview > 0) && (
            <div className="grid grid-cols-3 gap-3">
              <Card className={`p-5 text-center ${stats.newClaims > 0 ? "border-amber-300 bg-amber-50" : ""}`}>
                <div className="text-3xl font-black text-stone-900">{stats.newClaims}</div>
                <div className="mt-1 text-xs font-semibold uppercase tracking-wide text-stone-500">New claims</div>
                <div className="mt-0.5 text-xs text-stone-400">Need coordination</div>
              </Card>
              <Card className={`p-5 text-center ${stats.overdue > 0 ? "border-red-300 bg-red-50" : ""}`}>
                <div className="text-3xl font-black text-stone-900">{stats.overdue}</div>
                <div className="mt-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Overdue</div>
                <div className="mt-0.5 text-xs text-stone-400">Past arranged date</div>
              </Card>
              <Card className={`p-5 text-center ${stats.pendingReview > 0 ? "border-blue-300 bg-blue-50" : ""}`}>
                <div className="text-3xl font-black text-stone-900">{stats.pendingReview}</div>
                <div className="mt-1 text-xs font-semibold uppercase tracking-wide text-stone-500">Review queue</div>
                <div className="mt-0.5 text-xs text-stone-400">Guest listings</div>
              </Card>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: "Listings",  value: stats.listings },
              { label: "Claims",    value: stats.claims },
              { label: "Delivered", value: stats.delivered },
              { label: "Stories",   value: stats.stories },
            ].map(({ label, value }) => (
              <Card key={label} className="p-5 text-center">
                <div className="text-3xl font-black text-stone-900">{value}</div>
                <div className="mt-1 text-xs font-semibold uppercase tracking-wide text-stone-500">{label}</div>
              </Card>
            ))}
          </div>
          <p className="text-xs text-stone-400">{stats.users} registered user{stats.users !== 1 ? "s" : ""}</p>

          {/* Estimated value breakdown */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              { label: "Total estimated value", value: formatValue(stats.totalValue), sub: "All listings combined" },
              { label: "Claimed value",          value: formatValue(stats.claimedValue), sub: "Locked, in transit & delivered" },
              { label: "Available value",        value: formatValue(stats.availableValue), sub: "Still unclaimed" },
            ].map(({ label, value, sub }) => (
              <Card key={label} className="p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-stone-400">{label}</p>
                <p className="mt-1 text-2xl font-black text-stone-900 break-all">{value}</p>
                <p className="mt-0.5 text-xs text-stone-400">{sub}</p>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminDashboardPage() {
  return (
    <AdminGuard>
      <DashboardContent />
    </AdminGuard>
  );
}
