import type { Metadata } from "next";
import Link from "next/link";
import { AuthProvider } from "@/lib/auth-api";
import { BRAND_NAME } from "@/lib/brand";
import Navbar from "@/components/Navbar";
import "./globals.css";

export const metadata: Metadata = {
  title: `${BRAND_NAME} — Give What You Don't Need`,
  description:
    "List pre-loved items, claim what you need, earn karma points, share thank-you stories.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-stone-50 text-stone-900 antialiased">
        <AuthProvider>
          <div className="flex min-h-screen flex-col">

            <Navbar />

            <main className="mx-auto w-full max-w-screen-2xl flex-1 px-4 pb-20 sm:px-8">
              {children}
            </main>

            <footer className="border-t border-stone-200 bg-white">
              <div className="mx-auto max-w-screen-2xl px-4 py-10 sm:px-8">
                <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">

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
                      <li><Link href="/" className="hover:text-stone-900">All items</Link></li>
                      <li><Link href="/impact" className="hover:text-stone-900">Impact Wall</Link></li>
                      <li><Link href="/donate" className="hover:text-stone-900">Donate</Link></li>
                    </ul>
                  </div>

                  <div className="space-y-3">
                    <p className="text-xs font-bold uppercase tracking-widest text-stone-400">Give</p>
                    <ul className="space-y-2 text-sm text-stone-600">
                      <li><Link href="/list" className="hover:text-stone-900">List an item</Link></li>
                      <li><Link href="/dashboard" className="hover:text-stone-900">Dashboard</Link></li>
                      <li><Link href="/admin" className="hover:text-stone-900">Admin</Link></li>
                    </ul>
                  </div>

                  <div className="space-y-3">
                    <p className="text-xs font-bold uppercase tracking-widest text-stone-400">Account</p>
                    <ul className="space-y-2 text-sm text-stone-600">
                      <li><Link href="/signup" className="hover:text-stone-900">Sign up free</Link></li>
                      <li><Link href="/signin" className="hover:text-stone-900">Sign in</Link></li>
                    </ul>
                  </div>

                </div>

                <div className="mt-10 flex flex-col gap-2 border-t border-stone-100 pt-6 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-stone-400">© 2025 {BRAND_NAME}. Zero delivery cost to donors.</p>
                  <p className="text-xs text-stone-400">Recipients cover courier or pick up free at Safe Spots.</p>
                </div>
              </div>
            </footer>

          </div>
        </AuthProvider>
      </body>
    </html>
  );
}
