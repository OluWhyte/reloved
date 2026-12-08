"use client";

import { useCallback, useEffect, useState } from "react";
import AdminGuard from "@/app/admin/AdminGuard";
import { Card, Button, Badge, PageHeader } from "@/components/ui";

type User = {
  id: string;
  name: string;
  phone: string;
  karmaPoints: number;
  role: string;
  createdAt: string;
};

type Deletion = {
  id: string;
  email: string;
  name: string;
  role: string;
  listingsKept: number;
  claimsKept: number;
  storiesKept: number;
  deletedAt: string;
};

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });

function UsersContent() {
  const [users, setUsers] = useState<User[]>([]);
  const [deletions, setDeletions] = useState<Deletion[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [usersRes, auditRes] = await Promise.all([
        fetch("/api/admin/users", { credentials: "include" }),
        fetch("/api/admin/audit", { credentials: "include" }),
      ]);
      if (usersRes.ok) {
        const data = await usersRes.json();
        setUsers(data.users ?? []);
      }
      // A database that predates 20250115000000 has no audit table yet; the
      // user list is still worth showing in that case.
      if (auditRes.ok) {
        const data = await auditRes.json();
        setDeletions(data.deletions ?? []);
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

  const filtered = users.filter((u) =>
    !q || u.name.toLowerCase().includes(q.toLowerCase()) || u.phone.includes(q)
  );

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <PageHeader title="All Users" subtitle={`${users.length} registered`} />
        <Button variant="ghost" size="sm" onClick={reload} disabled={loading}>Refresh</Button>
      </div>

      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search by name or phone…"
        className="w-full rounded-none border border-stone-300 bg-white px-3 py-2 text-sm focus:border-stone-900 focus:outline-none"
      />

      <Card className="divide-y divide-stone-100">
        {loading && <p className="p-5 text-sm text-stone-400">Loading…</p>}
        {!loading && filtered.length === 0 && (
          <p className="p-5 text-sm text-stone-400">No users found.</p>
        )}
        {filtered.map((u) => (
          <div key={u.id} className="flex items-center justify-between gap-4 p-4">
            <div className="min-w-0">
              <p className="font-semibold text-stone-900 truncate">{u.name}</p>
              <p className="text-xs text-stone-400">{u.phone || "No phone"} · {u.karmaPoints} Reloved Points</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {u.role === "admin" && <Badge variant="dark">Admin</Badge>}
              <p className="text-xs text-stone-400 hidden sm:block">
                {shortDate(u.createdAt)}
              </p>
            </div>
          </div>
        ))}
      </Card>

      <div className="space-y-3">
        <div className="flex items-end justify-between gap-4">
          <PageHeader
            title="Deleted accounts"
            subtitle="Their items were kept. Each row is the record that an item was ever theirs."
          />
        </div>

        <Card className="divide-y divide-stone-100">
          {loading && <p className="p-5 text-sm text-stone-400">Loading…</p>}
          {!loading && deletions.length === 0 && (
            <p className="p-5 text-sm text-stone-400">No account has been deleted.</p>
          )}
          {deletions.map((d) => {
            const kept = [
              d.listingsKept > 0 && `${d.listingsKept} item${d.listingsKept === 1 ? "" : "s"}`,
              d.claimsKept > 0 && `${d.claimsKept} claim${d.claimsKept === 1 ? "" : "s"}`,
              d.storiesKept > 0 && `${d.storiesKept} stor${d.storiesKept === 1 ? "y" : "ies"}`,
            ].filter(Boolean) as string[];
            return (
              <div key={d.id} className="flex items-center justify-between gap-4 p-4">
                <div className="min-w-0">
                  <p className="font-semibold text-stone-900 truncate">{d.name || "Unknown name"}</p>
                  <p className="text-xs text-stone-400 truncate">{d.email || "No email recorded"}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {d.role === "admin" && <Badge variant="dark">Admin</Badge>}
                  <Badge variant={kept.length > 0 ? "default" : "muted"}>
                    {kept.length > 0 ? `kept ${kept.join(" · ")}` : "nothing kept"}
                  </Badge>
                  <p className="text-xs text-stone-400 hidden sm:block">{shortDate(d.deletedAt)}</p>
                </div>
              </div>
            );
          })}
        </Card>
      </div>
    </div>
  );
}

export default function AdminUsersPage() {
  return <AdminGuard><UsersContent /></AdminGuard>;
}
