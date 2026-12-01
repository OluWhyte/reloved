"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-api";
import { api } from "@/lib/api";
import { CURRENCIES, type Listing, type ThankStory } from "@/lib/types";
import { Card, Button, Input, Textarea, Alert, PageHeader } from "@/components/ui";

export default function ImpactPage() {
  const { user } = useAuth();
  const [stories, setStories] = useState<ThankStory[] | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [note, setNote] = useState("");
  const [title, setTitle] = useState("");
  const [err, setErr] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const [{ stories }, { items }] = await Promise.all([api.stories(), api.listings()]);
      setStories(stories);
      setListings(items);
    } catch {
      setStories([]);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(reload, 0);
    return () => clearTimeout(t);
  }, [reload]);

  const share = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) { setErr("Sign in to share a story."); return; }
    if (!title.trim() || !note.trim()) { setErr("Add item title and thank-you note."); return; }
    try {
      await api.createStory({ listingTitle: title.trim(), recipientName: user.name, note: note.trim() });
      setTitle(""); setNote(""); setErr(null); reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not post story.");
    }
  };

  const totalItems = listings.length;

  // Group value by currency for display
  const valueByCurrency = listings.reduce<Record<string, number>>((acc, l) => {
    if (!l.estimatedValue) return acc;
    const code = l.valueCurrency ?? "NGN";
    acc[code] = (acc[code] ?? 0) + l.estimatedValue;
    return acc;
  }, {});

  const valueDisplay = Object.entries(valueByCurrency).map(([code, total]) => {
    const symbol = CURRENCIES.find((c) => c.code === code)?.symbol ?? code;
    return `${symbol}${total.toLocaleString()}`;
  }).join(" + ") || "—";

  return (
    <div className="space-y-8 py-6">
      <PageHeader
        title="Impact Wall"
        subtitle="Proof that items reach real people."
      />

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Card className="p-5 space-y-1">
          <p className="text-xs font-bold uppercase tracking-widest text-stone-400">Items Listed</p>
          <p className="text-3xl font-black">{totalItems}</p>
        </Card>
        <Card className="p-5 space-y-1">
          <p className="text-xs font-bold uppercase tracking-widest text-stone-400">Value Processed</p>
          <p className="text-3xl font-black">{valueDisplay}</p>
        </Card>
        <Card className="p-5 space-y-1 col-span-2 sm:col-span-1">
          <p className="text-xs font-bold uppercase tracking-widest text-stone-400">Thank-you Stories</p>
          <p className="text-3xl font-black">{stories?.length ?? "—"}</p>
        </Card>
      </div>

      <Card className="space-y-4 p-5 sm:p-6">
        <h2 className="font-bold">Share your thank-you story</h2>
        {err && <Alert>{err}</Alert>}
        <form onSubmit={share} className="space-y-3">
          <Input placeholder="Item received e.g. Baby Cot" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Textarea className="min-h-24" placeholder="Thank-you note…" value={note} onChange={(e) => setNote(e.target.value)} />
          <Button type="submit">Post to Impact Wall</Button>
        </form>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {(stories ?? []).map((s) => (
          <Card key={s.id} className="space-y-2 p-4 sm:p-5">
            <div className="text-xs font-bold text-stone-900">{s.listingTitle}</div>
            <p className="text-stone-700 text-sm">&ldquo;{s.note}&rdquo;</p>
            <p className="text-xs text-stone-400">— {s.recipientName}, thanks to {s.donorName}</p>
          </Card>
        ))}
        {stories !== null && stories.length === 0 && (
          <div className="col-span-full py-16 text-center text-stone-400">No stories yet — be the first to share one.</div>
        )}
      </div>
    </div>
  );
}
