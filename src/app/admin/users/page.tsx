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

function UsersContent() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/users", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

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
                {new Date(u.createdAt).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}
              </p>
            </div>
          </div>
        ))}
      </Card>
    </div>
  );
}

export default function AdminUsersPage() {
  return <AdminGuard><UsersContent /></AdminGuard>;
}
