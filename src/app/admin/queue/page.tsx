"use client";

import { useCallback, useEffect, useState } from "react";
import AdminGuard from "@/app/admin/AdminGuard";
import { Card } from "@/components/ui";
import { Button } from "@/components/ui";
import { PageHeader } from "@/components/ui";
import { Badge } from "@/components/ui";

type QueueItem = {
  claimId: string;
  listingId: string;
  listingTitle: string;
  recipientName: string;
  deliveryMethod: string;
  status: string;
  donorPhone: string;
};

function QueueContent() {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [dispatching, setDispatching] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/queue", { credentials: "include" });
      if (res.ok) {
        const data = await res.json();
        setQueue(data.queue ?? []);
      }
    } catch {
      setQueue([]);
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

  async function dispatch(claimId: string) {
    setDispatching(claimId);
    try {
      const res = await fetch(`/api/admin/dispatch/${claimId}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });
      // A refused dispatch used to look exactly like a successful one: the row
      // comes back unchanged and the admin assumes the courier was sent.
      if (!res.ok) {
        const { error } = await res.json().catch(() => ({ error: "Could not dispatch this claim" }));
        alert(error);
      }
    } catch {
      alert("Network error — nothing was dispatched. Try again.");
    } finally {
      setDispatching(null);
      reload();
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <PageHeader
            title="Dispatch Queue"
            subtitle="Locked, paid and pickup-confirmed claims waiting for courier dispatch"
          />
        </div>

        <Card className="p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-black">
              Match queue{!loading && ` (${queue.length})`}
            </h2>
            <Button variant="ghost" size="sm" onClick={reload} disabled={loading}>
              Refresh
            </Button>
          </div>

          {loading && (
            <p className="text-sm text-stone-500">Loading queue…</p>
          )}

          {!loading && queue.length === 0 && (
            <p className="text-sm text-stone-500">
              No matches waiting. Locked or paid claims appear here.
            </p>
          )}

          {queue.map((item) => (
            <div
              key={item.claimId}
              className="rounded-xl border border-stone-200 p-4 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="font-bold text-stone-900 break-words">
                  {item.listingTitle}
                </div>
                <Badge>{item.status}</Badge>
              </div>
              <div className="text-sm text-stone-500 break-words">
                To <span className="font-medium text-stone-700">{item.recipientName}</span>
                {" "}via {item.deliveryMethod}
              </div>
              <div className="text-sm text-stone-500">
                Donor contact:{" "}
                <span className="font-medium text-stone-700">{item.donorPhone}</span>
              </div>
              <Button
                size="sm"
                variant="dark"
                onClick={() => dispatch(item.claimId)}
                disabled={dispatching === item.claimId}
              >
                {dispatching === item.claimId ? "Dispatching…" : "Dispatch courier"}
              </Button>
            </div>
          ))}
        </Card>
    </div>
  );
}

export default function AdminQueuePage() {
  return (
    <AdminGuard>
      <QueueContent />
    </AdminGuard>
  );
}
