"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { CURRENCIES, type ThankStory } from "@/lib/types";
import { Card, PageHeader } from "@/components/ui";

type ImpactStats = {
  itemsDelivered: number;
  valueByChannel: Record<string, number>;
  storiesShared: number;
};

export default function ImpactPage() {
  const [stories, setStories] = useState<ThankStory[] | null>(null);
  const [stats, setStats] = useState<ImpactStats | null>(null);

  const reload = useCallback(async () => {
    try {
      const [{ stories }, statsRes] = await Promise.all([
        api.stories(),
        fetch("/api/impact/stats").then((r) => r.json()),
      ]);
      setStories(stories);
      setStats(statsRes as ImpactStats);
    } catch {
      setStories([]);
      setStats({ itemsDelivered: 0, valueByChannel: {}, storiesShared: 0 });
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(reload, 0);
    return () => clearTimeout(t);
  }, [reload]);

  const itemsDelivered = stats?.itemsDelivered ?? 0;
  const valueByCurrency = stats?.valueByChannel ?? {};

  const valueDisplay = Object.entries(valueByCurrency).map(([code, total]) => {
    const symbol = CURRENCIES.find((c) => c.code === code)?.symbol ?? code;
    return `${symbol}${total.toLocaleString()}`;
  }).join(" · ") || "—";

  return (
    <div className="space-y-10 py-6">

      <PageHeader title="Impact Wall" />

      {/* Stats — big centered numbers */}
      <div className="grid grid-cols-2">
        <div className="flex flex-col items-center justify-center gap-2 py-12 px-6 text-center">
          <p className="text-6xl font-black sm:text-7xl lg:text-8xl">{itemsDelivered}</p>
          <p className="text-xs font-bold uppercase tracking-widest text-stone-400">Items Delivered</p>
        </div>
        <div className="flex flex-col items-center justify-center gap-2 py-12 px-6 text-center">
          <p className="text-4xl font-black leading-tight sm:text-5xl lg:text-6xl">{valueDisplay}</p>
          <p className="text-xs font-bold uppercase tracking-widest text-stone-400">Total Value</p>
        </div>
      </div>

      {/* Stories grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(stories ?? []).map((s) => (
          <Card key={s.id} className="flex flex-col justify-between gap-4 p-5">
            <p className="text-stone-700 text-sm leading-relaxed">&ldquo;{s.note}&rdquo;</p>
            <div className="flex items-center gap-3 border-t border-stone-100 pt-4">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone-900 text-xs font-black text-white">
                {s.recipientName.charAt(0).toUpperCase()}
              </div>
              <p className="text-xs text-stone-500">
                <span className="font-semibold text-stone-900">{s.recipientName}</span>
                {" received "}
                <span className="font-medium text-stone-700">{s.listingTitle}</span>
                {s.donorName ? <>, donated by <span className="font-medium text-stone-700">{s.donorName}</span></> : ""}
              </p>
            </div>
          </Card>
        ))}
        {stories !== null && stories.length === 0 && (
          <div className="col-span-full py-20 text-center text-stone-400">
            No stories yet — claim an item to share one.
          </div>
        )}
        {stories === null && (
          <div className="col-span-full py-20 text-center text-stone-400">Loading…</div>
        )}
      </div>
    </div>
  );
}
