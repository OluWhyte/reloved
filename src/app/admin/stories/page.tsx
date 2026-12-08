"use client";

import { useCallback, useEffect, useState } from "react";
import AdminGuard from "@/app/admin/AdminGuard";
import { Card, Button, PageHeader } from "@/components/ui";

type Story = {
  id: string;
  listingTitle: string;
  donorName: string;
  recipientName: string;
  note: string;
  createdAt: string;
};

function StoriesContent() {
  const [stories, setStories] = useState<Story[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/stories");
      if (res.ok) {
        const data = await res.json();
        setStories(data.stories ?? []);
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

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <PageHeader title="Thank-you Stories" subtitle={`${stories.length} shared`} />
        <Button variant="ghost" size="sm" onClick={reload} disabled={loading}>Refresh</Button>
      </div>

      <Card className="divide-y divide-stone-100">
        {loading && <p className="p-5 text-sm text-stone-400">Loading…</p>}
        {!loading && stories.length === 0 && (
          <p className="p-5 text-sm text-stone-400">No stories yet.</p>
        )}
        {stories.map((s) => (
          <div key={s.id} className="p-4 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-stone-900 truncate">{s.listingTitle}</p>
              <p className="text-xs text-stone-400 shrink-0">
                {new Date(s.createdAt).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" })}
              </p>
            </div>
            <p className="text-xs text-stone-400">{s.recipientName} received from {s.donorName || "donor"}</p>
            <p className="text-sm text-stone-600 italic">&ldquo;{s.note}&rdquo;</p>
          </div>
        ))}
      </Card>
    </div>
  );
}

export default function AdminStoriesPage() {
  return <AdminGuard><StoriesContent /></AdminGuard>;
}
