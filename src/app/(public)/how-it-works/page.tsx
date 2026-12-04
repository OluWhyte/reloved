import type { Metadata } from "next";
import Link from "next/link";
import { BRAND_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "How It Works",
  description:
    "Learn how to list a pre-loved item, claim for free, and earn Reloved Points on Reloved.",
  openGraph: {
    title: "How It Works",
    description:
      "Learn how to list a pre-loved item, claim for free, and earn Reloved Points on Reloved.",
  },
  twitter: {
    title: "How It Works",
    description:
      "Learn how to list a pre-loved item, claim for free, and earn Reloved Points on Reloved.",
  },
};

function Step({ number, title, children }: {
  number: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-5">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-stone-900 text-sm font-black text-white">
        {number}
      </div>
      <div className="space-y-1 pt-1.5">
        <h3 className="font-black text-stone-900">{title}</h3>
        <p className="text-sm leading-relaxed text-stone-600">{children}</p>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-6">
      <h2 className="text-xl font-black sm:text-2xl">{title}</h2>
      {children}
    </section>
  );
}

function Rule({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-stone-900" />
      <p className="text-sm leading-relaxed text-stone-600">{children}</p>
    </div>
  );
}

export default function HowItWorksPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-14 py-10 sm:py-16">

      {/* Hero */}
      <div className="space-y-3">
        <h1 className="text-4xl font-black leading-tight sm:text-5xl">
          How {BRAND_NAME} works
        </h1>
        <p className="text-base text-stone-500 sm:text-lg">
          A free marketplace for pre-loved items. Donors give, recipients claim, everyone wins.
        </p>
      </div>

      {/* For donors */}
      <Section title="Giving an item">
        <div className="space-y-6">
          <Step number="1" title="List your item — free">
            Take a photo, write a short description and an origin story, set an estimated value,
            and choose how you want to pick a recipient. No fees, no account required (though
            signing up lets you track everything in a dashboard).
          </Step>
          <Step number="2" title="Choose how the recipient is selected">
            <strong>First to Claim (FCFS)</strong> — the first person to apply gets it, automatically.
            The item locks the moment someone claims it.{" "}
            <strong>I&apos;ll Pick Myself (Manual)</strong> — you review applicants and choose who
            gets your item. Only available to signed-in donors.
          </Step>
          <Step number="3" title="Admin coordinates the handover">
            Once an item is claimed, our team contacts both you and the recipient to arrange a
            handover date. You don&apos;t need to manage logistics — we handle the coordination.
          </Step>
          <Step number="4" title="Item is collected or delivered">
            The recipient either collects the item from an agreed Safe Spot, or arranges a courier
            at their own cost. The donor pays nothing for delivery.
          </Step>
          <Step number="5" title="Earn Reloved Points">
            Every time a delivery is confirmed, you earn <strong>+1 Reloved Point</strong>. Points
            show on your profile and reflect your contribution to the community.
          </Step>
        </div>
      </Section>

      {/* For recipients */}
      <Section title="Claiming an item">
        <div className="space-y-6">
          <Step number="1" title="Browse available items">
            All listed items are free to browse. Filter by category or search by keyword or location.
            No account needed to look around.
          </Step>
          <Step number="2" title="Apply for what you need">
            Click <strong>I Want This</strong> on any available item. Choose self-pickup (free — you
            collect from the donor directly) or courier (Reloved will arrange delivery on your behalf
            once courier booking launches). You need a free account to claim.
          </Step>
          <Step number="3" title="Your claim locks the item">
            On First-to-Claim listings, the item locks for you the moment you apply. On manual
            listings, the donor reviews all applicants and picks one.
          </Step>
          <Step number="4" title="Admin reaches out">
            Our team contacts you to agree a handover date. The date will appear in your dashboard
            once it&apos;s set. If you don&apos;t follow through by the agreed date, the item may
            be released back to the pool.
          </Step>
          <Step number="5" title="Confirm receipt and share your story">
            Once you have the item, confirm receipt in your dashboard. You&apos;ll then be invited
            to share a short thank-you story on the Impact Wall — optional, but it means a lot to donors.
          </Step>
        </div>
      </Section>

      {/* Reloved Points */}
      <Section title="Reloved Points">
        <div className="rounded-xl border border-stone-200 bg-stone-50 p-6 space-y-4">
          <p className="text-sm leading-relaxed text-stone-700">
            Reloved Points are {BRAND_NAME}&apos;s way of recognising donors. Every confirmed delivery
            adds <strong>+1 point</strong> to your profile. They don&apos;t have a cash value — they
            are a public record of how much you&apos;ve contributed.
          </p>
          <div className="space-y-3">
            <Rule>Points are earned by donors when a recipient confirms receipt of their item.</Rule>
            <Rule>They show on your dashboard and are visible to the community over time.</Rule>
            <Rule>You can&apos;t buy them, transfer them, or lose them.</Rule>
            <Rule>Future features will surface high-karma donors on a leaderboard.</Rule>
          </div>
        </div>
      </Section>

      {/* Rules */}
      <Section title="Community rules">
        <div className="space-y-3">
          <Rule>Items must be pre-owned and in usable condition. No broken, unsafe, or counterfeit goods.</Rule>
          <Rule>Donors give freely — no hidden fees, no payment requests to recipients.</Rule>
          <Rule>Recipients claim items they genuinely need, not to resell.</Rule>
          <Rule>If you can&apos;t follow through on a claim, cancel early so others get a chance.</Rule>
          <Rule>Admin may release a locked item back if a recipient misses the agreed date without notice.</Rule>
          <Rule>Be kind. This community runs on trust.</Rule>
        </div>
      </Section>

      {/* CTA */}
      <div className="flex flex-wrap gap-3 border-t border-stone-200 pt-10">
        <Link
          href="/list"
          className="inline-flex items-center justify-center rounded-none bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-black transition-colors"
        >
          List an item →
        </Link>
        <Link
          href="/browse"
          className="inline-flex items-center justify-center rounded-none border border-stone-300 bg-white px-5 py-2.5 text-sm font-semibold text-stone-800 hover:bg-stone-100 transition-colors"
        >
          Browse items
        </Link>
      </div>

    </div>
  );
}
