import type { Metadata, Viewport } from "next";
import { AuthProvider } from "@/lib/auth-api";
import { BRAND_NAME, BRAND_DOMAIN, BRAND_TAGLINE, BRAND_DESCRIPTION } from "@/lib/brand";
import {
  DEFAULT_OG_IMAGE,
  GEO_TAGS,
  SITE_KEYWORDS,
  SITE_LOCALE,
  TWITTER_HANDLE,
  jsonLdGraph,
  organizationJsonLd,
  websiteJsonLd,
} from "@/lib/seo";
import JsonLd from "@/components/JsonLd";
import "./globals.css";

export const viewport: Viewport = {
  themeColor: "#1c1917",
  width: "device-width",
  initialScale: 1,
};

/**
 * Site-wide defaults.
 *
 * Deliberately **no** `alternates.canonical` here: metadata set on a layout is
 * inherited by every child route, so a canonical in this file would tell Google
 * that `/browse`, `/how-it-works` and every item page are duplicates of the
 * home page. Each page declares its own canonical through `pageMetadata()`
 * (`src/lib/seo.ts`).
 *
 * `openGraph.images` *is* site-wide on purpose — that is the fallback share
 * card for pages with nothing more specific, and a page that ships a colocated
 * `opengraph-image` file replaces it automatically.
 */
export const metadata: Metadata = {
  metadataBase: new URL(BRAND_DOMAIN),
  title: {
    default: `${BRAND_NAME} — ${BRAND_TAGLINE}`,
    template: `%s — ${BRAND_NAME}`,
  },
  description: BRAND_DESCRIPTION,
  applicationName: BRAND_NAME,
  keywords: SITE_KEYWORDS,
  authors: [{ name: BRAND_NAME, url: BRAND_DOMAIN }],
  creator: BRAND_NAME,
  publisher: BRAND_NAME,
  category: "marketplace",
  // Only the Googlebot-specific extras live here. A top-level `index/follow`
  // would be inherited by every route and produce a second, contradicting
  // `<meta name="robots">` on pages that are legitimately `noindex` (a missing
  // item, the sign-in form). Pages that need `noindex` say so themselves.
  robots: {
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: SITE_LOCALE,
    url: BRAND_DOMAIN,
    siteName: BRAND_NAME,
    title: `${BRAND_NAME} — ${BRAND_TAGLINE}`,
    description: BRAND_DESCRIPTION,
    images: [{ ...DEFAULT_OG_IMAGE }],
  },
  twitter: {
    card: "summary_large_image",
    site: TWITTER_HANDLE,
    creator: TWITTER_HANDLE,
    title: `${BRAND_NAME} — ${BRAND_TAGLINE}`,
    description: BRAND_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE.url],
  },
  // Local-search signals: Reloved serves Lagos and Nigeria, and these tags say
  // so in the form Bing and the smaller directory crawlers actually read.
  other: {
    ...GEO_TAGS,
    "apple-mobile-web-app-title": BRAND_NAME,
  },
  formatDetection: { telephone: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-NG">
      <body className="bg-stone-50 text-stone-900 antialiased">
        {/* Organization + WebSite on every page: engines resolve
            `seller: { "@id": "…/#organization" }` in item markup against this. */}
        <JsonLd data={jsonLdGraph([organizationJsonLd(), websiteJsonLd()])} />
        <AuthProvider>
          <div className="flex min-h-screen flex-col">
            {children}
          </div>
        </AuthProvider>
      </body>
    </html>
  );
}
