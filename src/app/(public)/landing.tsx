"use client";

import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";

export default function Landing() {
  return (
    <div className="space-y-10 py-8">

      {/* Hero */}
      <section className="pt-8 pb-10 sm:pt-16 sm:pb-16 lg:pt-24 lg:pb-24">
        <div className="max-w-4xl space-y-6 sm:space-y-8 lg:space-y-12">
          <h1 className="text-5xl font-black leading-[1.05] tracking-tight sm:text-7xl lg:text-8xl">
            Give what you don&apos;t need.<br /> Relove what you find.
          </h1>
          <p className="text-base text-stone-500 sm:text-xl lg:text-2xl">
            Free pre-loved items from real people. Give · Claim · Thank
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/browse"
              className="inline-flex items-center justify-center rounded-none bg-stone-900 px-6 py-3 text-sm font-semibold text-white hover:bg-black transition-colors sm:text-base"
            >
              Browse free items
            </Link>
            <Link
              href="/signup"
              className="inline-flex items-center justify-center rounded-none border border-stone-300 bg-white px-6 py-3 text-sm font-semibold text-stone-800 hover:bg-stone-100 transition-colors sm:text-base"
            >
              Create free account
            </Link>
          </div>
        </div>
      </section>

      {/* Three pillars */}
      <section className="grid gap-4 sm:grid-cols-3">
        {[
          {
            title: "List in minutes",
            body: "Photograph your pre-loved item, tell its story, and publish. No fees, no commissions — ever.",
          },
          {
            title: "Claim for free",
            body: "Find what you need nearby and apply in one tap. First to claim wins, or donors pick who gets it.",
          },
          {
            title: "Share the thanks",
            body: "After handover, share a thank-you story. Donors earn karma points for every confirmed delivery.",
          },
        ].map(({ title, body }) => (
          <div key={title} className="rounded-xl border border-stone-200 bg-white p-6 space-y-2">
            <h3 className="font-black">{title}</h3>
            <p className="text-sm leading-relaxed text-stone-600">{body}</p>
          </div>
        ))}
      </section>

      {/* How it works teaser */}
      <section className="flex flex-col items-start gap-4 rounded-xl bg-stone-900 p-8 text-white sm:p-12">
        <h2 className="text-2xl font-black sm:text-3xl">How {BRAND_NAME} works</h2>
        <p className="max-w-xl text-sm leading-relaxed text-stone-300 sm:text-base">
          Donors list what they no longer need. Recipients claim what they do.
          Our team coordinates every handover so both sides can trust the process.
        </p>
        <Link
          href="/how-it-works"
          className="inline-flex items-center justify-center rounded-none bg-white px-5 py-2.5 text-sm font-semibold text-stone-900 hover:bg-stone-100 transition-colors"
        >
          Read the full guide →
        </Link>
      </section>

    </div>
  );
}
