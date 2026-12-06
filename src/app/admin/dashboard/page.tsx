"use client";

import { useEffect, useState } from "react";
import AdminGuard from "@/app/admin/AdminGuard";
import { Card } from "@/components/ui";
import { LinkButton } from "@/components/ui";
import { PageHeader } from "@/components/ui";

const TOKEN_KEY = "reloved.admin.token";

type Stats = {
  listings: number;
  claims: number;
  users: number;
  delivered: number;
  stories: number;
  newClaims: number;
  overdue: number;
  pendingReview: number;
};

function DashboardContent() {
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    async function loadStats() {
      const token = localStorage.getItem(TOKEN_KEY) ?? "";
      try {
        const res = await fetch("/api/admin/stats", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          setStats(data);
        }
      } catch {
        // stats are non-critical; fail silently
      }
    }
    loadStats();
  }, []);

  const navItems = [
    { href: "/admin/claims", label: "Claims Management", description: "Coordinate pickups and deliveries" },
    { href: "/admin/queue", label: "Dispatch Queue", description: "Claims ready for courier dispatch" },
    { href: "/admin/listings", label: "All Listings", description: "Browse and manage every listing" },
    { href: "/admin/users", label: "All Users", description: "View registered donors and recipients" },
    { href: "/admin/stories", label: "Stories", description: "Thank-you stories from recipients" },
  ];

  return (
    <div className="max-w-4xl space-y-8">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <PageHeader
            title="Admin Dashboard"
            subtitle="Reloved operations panel"
          />
        </div>

        {/* Stats */}
        {stats && (
          <div className="space-y-3">
            {/* Needs attention */}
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
            {/* Overall numbers */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Listings",  value: stats.listings },
                { label: "Claims",    value: stats.claims },
                { label: "Delivered", value: stats.delivered },
                { label: "Stories",   value: stats.stories },
              ].map(({ label, value }) => (
                <Card key={label} className="p-5 text-center">
                  <div className="text-3xl font-black text-stone-900">{value}</div>
                  <div className="mt-1 text-xs font-semibold uppercase tracking-wide text-stone-500">
                    {label}
                  </div>
                </Card>
              ))}
            </div>
            <p className="text-xs text-stone-400">{stats.users} registered user{stats.users !== 1 ? "s" : ""}</p>
          </div>
        )}

        {/* Navigation */}
        <div>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">
            Sections
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {navItems.map(({ href, label, description }) => (
              <Card key={href} className="p-5 hover:shadow-md transition-shadow">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <div className="font-bold text-stone-900">{label}</div>
                    <div className="mt-0.5 text-xs text-stone-500">{description}</div>
                  </div>
                  <LinkButton href={href} variant="ghost" size="sm">
                    Open →
                  </LinkButton>
                </div>
              </Card>
            ))}
          </div>
        </div>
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
