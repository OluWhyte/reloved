import type { Metadata } from "next";
import Link from "next/link";
import { AuthProvider } from "@/lib/auth-api";
import { BRAND_NAME } from "@/lib/brand";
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
            {children}
          </div>
        </AuthProvider>
      </body>
    </html>
  );
}
