"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BRAND_NAME } from "@/lib/brand";

const HIDE_ON = ["/dashboard"];

function FooterInner() {
  const pathname = usePathname();
  if (HIDE_ON.includes(pathname)) return null;

  return (
    <footer className="border-t border-stone-200 bg-white">
      <div className="mx-auto max-w-screen-2xl px-4 py-10 sm:px-8">
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">

          <div className="col-span-2 sm:col-span-1 space-y-2">
            <div className="text-xl font-black tracking-tight">{BRAND_NAME}</div>
            <p className="text-sm text-stone-500 leading-relaxed">
              Give what you don&apos;t need.<br />Relove what you find.
            </p>
            <p className="text-xs text-stone-400">Give · Claim · Thank</p>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-widest text-stone-400">Browse</p>
            <ul className="space-y-2 text-sm text-stone-600">
              <li><Link href="/browse" className="hover:text-stone-900">Browse items</Link></li>
              <li><Link href="/impact" className="hover:text-stone-900">Impact Wall</Link></li>
              <li><Link href="/how-it-works" className="hover:text-stone-900">How it works</Link></li>
            </ul>
          </div>

          <div className="space-y-3">
            <p className="text-xs font-bold uppercase tracking-widest text-stone-400">Give</p>
            <ul className="space-y-2 text-sm text-stone-600">
              <li><Link href="/list" className="hover:text-stone-900">List an item</Link></li>
              <li><Link href="/donate" className="hover:text-stone-900">Support us</Link></li>
            </ul>
          </div>

        </div>

        <div className="mt-10 flex flex-col gap-2 border-t border-stone-100 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-stone-400">© 2026 {BRAND_NAME}. Zero delivery cost to donors.</p>
          <p className="text-xs text-stone-400">Recipients cover paid delivery or pick up free at Safe Spots.</p>
        </div>
      </div>
    </footer>
  );
}

export default function Footer() {
  return (
    <Suspense fallback={null}>
      <FooterInner />
    </Suspense>
  );
}
