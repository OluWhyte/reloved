"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth-api";
import { BRAND_NAME } from "@/lib/brand";
import { LinkButton, Button } from "@/components/ui";

export default function Navbar() {
  const { user, signout } = useAuth();
  const [open, setOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);

  // Close when clicking outside the header
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  return (
    <header ref={headerRef} className="sticky top-0 z-40 border-b border-stone-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-screen-2xl items-center justify-between px-4 py-2.5 sm:px-8 sm:py-3">

        {/* Logo */}
        <Link href="/" aria-label={`${BRAND_NAME} home`}>
          <span className="text-xl font-black tracking-tight sm:text-2xl">{BRAND_NAME}</span>
        </Link>

        {/* Desktop + tablet nav */}
        {/* Desktop nav */}
        <nav className="hidden md:flex items-center gap-1">
          <LinkButton href="/how-it-works" variant="ghost" size="sm">How it works</LinkButton>
          <LinkButton href="/donate" variant="ghost" size="sm">Support us</LinkButton>
        </nav>

        <div className="hidden md:flex items-center gap-1.5">
          {user ? (
            <>
              <LinkButton href="/list" size="sm">List item</LinkButton>
              <LinkButton href="/dashboard" variant="ghost" size="sm">Dashboard</LinkButton>
              <Button variant="ghost" size="sm" onClick={signout}>Sign out</Button>
            </>
          ) : (
            <>
              <LinkButton href="/signin" variant="ghost" size="sm">Sign in</LinkButton>
              <LinkButton href="/signup" size="sm">Sign up</LinkButton>
            </>
          )}
        </div>

        {/* Mobile: Donate + hamburger */}
        <div className="flex items-center gap-2 md:hidden">
          <LinkButton href="/donate" variant="ghost" size="sm">Support us</LinkButton>
          <button
            onClick={() => setOpen((o) => !o)}
            aria-label="Toggle menu"
            className="flex h-9 w-9 flex-col items-center justify-center gap-1.5 rounded-lg hover:bg-stone-100"
          >
            <span className={`block h-0.5 w-5 bg-stone-900 transition-all duration-200 ${open ? "translate-y-2 rotate-45" : ""}`} />
            <span className={`block h-0.5 w-5 bg-stone-900 transition-all duration-200 ${open ? "opacity-0" : ""}`} />
            <span className={`block h-0.5 w-5 bg-stone-900 transition-all duration-200 ${open ? "-translate-y-2 -rotate-45" : ""}`} />
          </button>
        </div>

      </div>

      {/* Mobile dropdown */}
      {open && (
        <div className="absolute left-0 right-0 top-full z-50 border-b border-stone-200 bg-white shadow-lg md:hidden">
          <nav className="flex flex-col divide-y divide-stone-100 px-4 py-3">
            <Link href="/browse" onClick={() => setOpen(false)}
              className="px-3 py-4 text-sm font-semibold text-stone-900 hover:bg-stone-50">
              Browse items
            </Link>
            <Link href="/list" onClick={() => setOpen(false)}
              className="px-3 py-4 text-sm font-semibold text-stone-900 hover:bg-stone-50">
              List an item — free
            </Link>
            <Link href="/impact" onClick={() => setOpen(false)}
              className="px-3 py-4 text-sm font-medium text-stone-700 hover:bg-stone-50">
              Impact Wall
            </Link>
            <Link href="/how-it-works" onClick={() => setOpen(false)}
              className="px-3 py-4 text-sm font-medium text-stone-700 hover:bg-stone-50">
              How it works
            </Link>
            {user ? (
              <>
                <Link href="/dashboard" onClick={() => setOpen(false)}
                  className="px-3 py-4 text-sm font-medium text-stone-700 hover:bg-stone-50">
                  Dashboard
                </Link>
                <button onClick={() => { signout(); setOpen(false); }}
                  className="px-3 py-4 text-left text-sm font-medium text-stone-500 hover:bg-stone-50">
                  Sign out
                </button>
              </>
            ) : (
              <>
                <Link href="/signup" onClick={() => setOpen(false)}
                  className="px-3 py-4 text-sm font-medium text-stone-700 hover:bg-stone-50">
                  Sign up — free
                </Link>
                <Link href="/signin" onClick={() => setOpen(false)}
                  className="px-3 py-4 text-sm font-medium text-stone-500 hover:bg-stone-50">
                  Sign in
                </Link>
              </>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
