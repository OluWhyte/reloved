"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { CATEGORIES, type Listing } from "@/lib/types";
import { Badge, Card, LinkButton, Input } from "@/components/ui";

const ALL_CATS = ["All", ...CATEGORIES];

export default function HomePage() {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("All");
  const [items, setItems] = useState<Listing[] | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const { items } = await api.listings();
        if (alive) setItems(items);
      } catch {
        if (alive) setItems([]);
      }
    };
    const t = setTimeout(load, 0);
    return () => { alive = false; clearTimeout(t); };
  }, []);

  const counts = useMemo(() => {
    const map: Record<string, number> = { All: (items ?? []).length };
    for (const i of items ?? []) {
      map[i.category] = (map[i.category] ?? 0) + 1;
    }
    return map;
  }, [items]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (items ?? []).filter((i) => {
      if (i.status !== "available") return false;
      const okCat = cat === "All" || i.category === cat;
      const okQ = !needle || (i.title + " " + i.description + " " + i.location).toLowerCase().includes(needle);
      return okCat && okQ;
    });
  }, [items, q, cat]);

  return (
    <div className="space-y-6">

      {/* Hero */}
      <section className="pt-10 pb-16 sm:pt-16 sm:pb-24 lg:pt-24 lg:pb-32">
        <div className="max-w-4xl space-y-6 sm:space-y-8 lg:space-y-12">
          <h1 className="text-5xl font-black leading-[1.05] tracking-tight sm:text-7xl lg:text-8xl xl:text-9xl">
            Give what you don&apos;t need.<br /> Relove what you find.
          </h1>
          <p className="text-base text-stone-500 sm:text-xl lg:text-2xl">Give · Claim · Thank</p>
          <div className="flex flex-wrap gap-3">
            <LinkButton href="/list" className="sm:text-base sm:px-6 sm:py-3">List an item — free</LinkButton>
            <LinkButton href="/signup" variant="ghost" className="sm:text-base sm:px-6 sm:py-3">Browse Free Items</LinkButton>
          </div>
        </div>
      </section>

      {/* Sidebar + Grid layout */}
      <div className="flex gap-6 items-start">

        {/* Category sidebar — tablet + desktop */}
        <aside className="hidden md:flex md:flex-col md:w-44 lg:w-52 shrink-0 sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto gap-1">
          {/* Search lives here on tablet/desktop */}
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search…"
            className="mb-3"
          />
          <p className="mb-1 text-xs font-bold uppercase tracking-widest text-stone-400">Categories</p>
          {ALL_CATS.map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-left transition-colors ${
                cat === c
                  ? "bg-stone-900 text-white"
                  : "text-stone-600 hover:bg-stone-100 hover:text-stone-900"
              }`}
            >
              <span>{c}</span>
              {counts[c] !== undefined && (
                <span className={`text-xs ${cat === c ? "text-stone-300" : "text-stone-400"}`}>
                  {counts[c]}
                </span>
              )}
            </button>
          ))}
        </aside>

        {/* Main content */}
        <div className="flex-1 min-w-0 space-y-4">

          {/* Mobile: search + category pills */}
          <div className="flex flex-col gap-2 md:hidden">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search items, location…"
            />
            <div className="flex flex-wrap gap-1">
              {ALL_CATS.map((c) => (
                <button
                  key={c}
                  onClick={() => setCat(c)}
                  className={`rounded-none border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    cat === c
                      ? "border-stone-900 bg-stone-900 text-white"
                      : "border-stone-200 bg-white text-stone-600 hover:border-stone-400 hover:text-stone-900"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {/* Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((i) => (
              <a key={i.id} href={`/items/${i.id}`}>
                <Card className="h-full overflow-hidden transition-shadow hover:shadow-md">
                  <div className="grid h-44 place-items-center overflow-hidden bg-gradient-to-br from-stone-100 to-stone-200 text-5xl">
                    {i.photos[0] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={i.photos[0]} alt={i.title} className="h-full w-full object-cover" />
                    ) : (
                      <span>📦</span>
                    )}
                  </div>
                  <div className="space-y-2 p-4">
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="muted">{i.category}</Badge>
                      {i.condition && <Badge variant="muted">{i.condition}</Badge>}
                    </div>
                    <h3 className="break-words font-bold leading-snug">{i.title}</h3>
                    <p className="break-words text-xs text-stone-500">{i.location} · by {i.donorName}</p>
                    <p className="line-clamp-2 break-words text-sm text-stone-600">{i.description}</p>
                    <p className="break-words text-xs italic text-stone-400">
                      &ldquo;{i.originStory.slice(0, 80)}{i.originStory.length > 80 ? "…" : ""}&rdquo;
                    </p>
                  </div>
                </Card>
              </a>
            ))}

            {items === null && (
              <div className="col-span-full py-16 text-center text-stone-400">Loading items…</div>
            )}
            {items !== null && filtered.length === 0 && (
              <div className="col-span-full py-16 text-center text-stone-400">
                No items match.{" "}
                <a href="/list" className="font-semibold text-stone-900 underline">List the first one.</a>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
