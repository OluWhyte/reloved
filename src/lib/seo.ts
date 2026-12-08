/**
 * SEO, link-preview and GEO (generative-engine) configuration.
 *
 * One place for everything a crawler reads: canonical URLs, Open Graph cards,
 * Twitter cards, the `schema.org` graph, and the geo signals that tie Reloved
 * to a real place (Lagos, Nigeria) instead of being an anonymous domain.
 *
 * Two rules this file exists to enforce:
 *
 * 1. **Every page states its own canonical.** The root layout used to set
 *    `alternates.canonical` to the apex domain, which Next.js then inherited
 *    *for every route* — so `/browse`, `/how-it-works` and every item page all
 *    told Google they were duplicates of the home page. Canonicals now come
 *    from `pageMetadata()`, per route.
 * 2. **Link previews must not depend on JavaScript.** WhatsApp, Facebook,
 *    LinkedIn and Slack are "HTML-limited" bots: they read the first response
 *    and never hydrate. Anything a preview needs (title, description, image)
 *    has to be in the server metadata, which is why item pages resolve theirs
 *    from the database in `generateMetadata`.
 */
import type { Metadata } from "next";
import { BRAND_DESCRIPTION, BRAND_DOMAIN, BRAND_NAME, BRAND_TAGLINE } from "./brand";
import type { Listing } from "./types";

/** Public handle used in `twitter:site` / `twitter:creator`. */
export const TWITTER_HANDLE = "@reloved_ng";

/** Content language — Nigerian English. */
export const SITE_LOCALE = "en_NG";

/**
 * Primary search intents. Kept short on purpose: keyword stuffing in
 * `<meta name="keywords">` is ignored by Google and makes the tag worthless.
 */
export const SITE_KEYWORDS = [
  "free items Nigeria",
  "free items Lagos",
  "donate items Lagos",
  "pre-loved items Nigeria",
  "free marketplace Nigeria",
  "give away items for free",
  "claim free items",
  "second hand items Lagos",
  "charity marketplace Nigeria",
  "Reloved",
];

/**
 * Where the marketplace operates. Used for the geo meta tags (local search)
 * and as `areaServed` in the structured data, so assistants answering
 * "where can I give away furniture in Lagos?" have a machine-readable answer.
 */
export const GEO = {
  country: "Nigeria",
  countryCode: "NG",
  region: "NG-LA",
  placename: "Lagos",
  latitude: 6.5244,
  longitude: 3.3792,
} as const;

/** `<meta name="geo.*">` — still read by Bing and several local-search crawlers. */
export const GEO_TAGS: Record<string, string> = {
  "geo.region": GEO.region,
  "geo.placename": GEO.placename,
  "geo.position": `${GEO.latitude};${GEO.longitude}`,
  ICBM: `${GEO.latitude}, ${GEO.longitude}`,
};

/** The share card rendered by `src/app/og.png/route.tsx`. */
export const DEFAULT_OG_IMAGE = {
  url: "/og.png",
  width: 1200,
  height: 630,
  alt: `${BRAND_NAME} — ${BRAND_TAGLINE}`,
} as const;

/** Absolute URL for a site path. Canonicals, OG images and JSON-LD need one. */
export function absoluteUrl(path = "/"): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${BRAND_DOMAIN}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Canonical path of an item page. */
export function listingPath(id: string): string {
  return `/items/${id}`;
}

type PageMetadataInput = {
  /** Short title. The root layout template appends "— Reloved". */
  title?: string;
  description?: string;
  /** Site-relative path this page canonically lives at, e.g. `/browse`. */
  path?: string;
  keywords?: string[];
  /** Keep the page out of the index (search, thin or private pages). */
  noIndex?: boolean;
  ogType?: "website" | "article";
};

/**
 * Build a complete `Metadata` object for a static page: canonical, OG and
 * Twitter card in one call, all derived from the same title/description so the
 * three never drift apart.
 */
export function pageMetadata({
  title,
  description = BRAND_DESCRIPTION,
  path = "/",
  keywords = [],
  noIndex = false,
  ogType = "website",
}: PageMetadataInput = {}): Metadata {
  const fullTitle = title ? `${title} — ${BRAND_NAME}` : `${BRAND_NAME} — ${BRAND_TAGLINE}`;
  const url = absoluteUrl(path);

  return {
    title,
    description,
    keywords: keywords.length > 0 ? [...keywords, ...SITE_KEYWORDS] : SITE_KEYWORDS,
    alternates: { canonical: url },
    openGraph: {
      type: ogType,
      locale: SITE_LOCALE,
      url,
      siteName: BRAND_NAME,
      title: fullTitle,
      description,
      images: [{ ...DEFAULT_OG_IMAGE }],
    },
    twitter: {
      card: "summary_large_image",
      site: TWITTER_HANDLE,
      creator: TWITTER_HANDLE,
      title: fullTitle,
      description,
      images: [DEFAULT_OG_IMAGE.url],
    },
    // `googleBot` has to be repeated: the root layout sets those extras, and a
    // page that omits it inherits `index, follow` for Googlebot alone.
    ...(noIndex
      ? {
          robots: {
            index: false,
            follow: true,
            googleBot: { index: false, follow: true },
          },
        }
      : {}),
  };
}

/** Collapse whitespace and cut on a word boundary — meta descriptions are ~160 chars. */
export function truncate(text: string, max = 155): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > 60 ? cut.slice(0, lastSpace) : cut).replace(/[.,;:]$/, "")}…`;
}

/**
 * Metadata for one item page.
 *
 * Title, description and canonical are all backed by the listing itself so
 * that a shared link previews the actual thing being given away — "Used Table
 * — Free on Reloved" rather than the site tagline.
 *
 * The share *image* is deliberately not set here: it comes from the colocated
 * `opengraph-image.tsx`, which renders the photo with the brand card. Setting
 * `images` here would override that file.
 */
export function listingMetadata(listing: Listing): Metadata {
  const title = `${listing.title} — Free on ${BRAND_NAME}`;
  const facts = [listing.condition, listing.category, listing.location]
    .filter(Boolean)
    .join(" · ");
  const description = truncate(
    `${facts}. ${listing.description || `${listing.title} is free to claim on ${BRAND_NAME}.`}`
  );
  const url = absoluteUrl(listingPath(listing.id));

  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      locale: SITE_LOCALE,
      url,
      siteName: BRAND_NAME,
      title,
      description,
    },
    twitter: {
      card: "summary_large_image",
      site: TWITTER_HANDLE,
      creator: TWITTER_HANDLE,
      title,
      description,
    },
    // A claimed or delivered item is still worth crawling — its page explains
    // what happened — but nothing about it is worth ranking.
    ...(listing.status === "available"
      ? {}
      : { robots: { index: false, follow: true } }),
  };
}

/**
 * Canonical link-out targets for generative engines. Every entry is a real,
 * public page; `llms.txt` and any crawler-facing summary reuse this list so
 * they cannot describe a route that no longer exists.
 */
export const KEY_PAGES: Array<{ label: string; path: string; summary: string }> = [
  {
    label: "Home",
    path: "/",
    summary: `${BRAND_NAME} — a free marketplace for pre-loved items in Nigeria.`,
  },
  {
    label: "Browse free items",
    path: "/browse",
    summary: "Every item currently available to claim, filtered by category, keyword or location.",
  },
  {
    label: "How it works",
    path: "/how-it-works",
    summary: "The donor and recipient journeys, handover rules and how Reloved Points are earned.",
  },
  {
    label: "Impact wall",
    path: "/impact",
    summary: "Delivered items, total value given away, and thank-you stories from recipients.",
  },
  {
    label: "List an item",
    path: "/list",
    summary: "The guest-friendly listing form. No account or fee required to give an item away.",
  },
  {
    label: "Sign up",
    path: "/signup",
    summary: "Free account for tracking listings, claims and Reloved Points.",
  },
];

/* ------------------------------------------------------------------ *
 * Structured data (schema.org)
 * ------------------------------------------------------------------ */

type JsonLdNode = Record<string, unknown>;

const ORG_ID = `${BRAND_DOMAIN}/#organization`;
const SITE_ID = `${BRAND_DOMAIN}/#website`;

/** Who runs Reloved, and where. */
export function organizationJsonLd(): JsonLdNode {
  return {
    "@type": "Organization",
    "@id": ORG_ID,
    name: BRAND_NAME,
    alternateName: `${BRAND_NAME} Nigeria`,
    url: BRAND_DOMAIN,
    logo: {
      "@type": "ImageObject",
      url: absoluteUrl(DEFAULT_OG_IMAGE.url),
      width: DEFAULT_OG_IMAGE.width,
      height: DEFAULT_OG_IMAGE.height,
    },
    description: BRAND_DESCRIPTION,
    slogan: BRAND_TAGLINE,
    address: {
      "@type": "PostalAddress",
      addressLocality: GEO.placename,
      addressRegion: GEO.placename,
      addressCountry: GEO.countryCode,
    },
    areaServed: [
      { "@type": "Country", name: GEO.country },
      { "@type": "City", name: GEO.placename },
    ],
    knowsLanguage: ["en-NG", "en"],
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      areaServed: GEO.countryCode,
      availableLanguage: ["English"],
    },
  };
}

/** The site itself, as a searchable entity. */
export function websiteJsonLd(): JsonLdNode {
  return {
    "@type": "WebSite",
    "@id": SITE_ID,
    url: BRAND_DOMAIN,
    name: BRAND_NAME,
    description: BRAND_DESCRIPTION,
    inLanguage: SITE_LOCALE,
    publisher: { "@id": ORG_ID },
  };
}

/** Home → Browse → item, so search results show a readable trail. */
export function breadcrumbJsonLd(
  crumbs: Array<{ name: string; path: string }>
): JsonLdNode {
  return {
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path),
    })),
  };
}

/**
 * One listing, as a `Product` with a free `Offer`.
 *
 * This is the node generative engines quote when someone asks "where can I get
 * a free table in Lagos?" — so it carries availability, condition, place and
 * the canonical URL of the item page.
 */
export function listingJsonLd(listing: Listing): JsonLdNode {
  const url = absoluteUrl(listingPath(listing.id));
  const available = listing.status === "available";

  const node: JsonLdNode = {
    "@type": "Product",
    "@id": `${url}#product`,
    name: listing.title,
    description: listing.description || `${listing.title}, free to claim on ${BRAND_NAME}.`,
    url,
    category: listing.category || "Other",
    // Every listing here is second-hand by definition.
    itemCondition: "https://schema.org/UsedCondition",
    offers: {
      "@type": "Offer",
      url,
      price: "0",
      priceCurrency: listing.valueCurrency || "NGN",
      availability: available ? "https://schema.org/InStock" : "https://schema.org/SoldOut",
      itemCondition: "https://schema.org/UsedCondition",
      seller: { "@id": ORG_ID },
      areaServed: { "@type": "City", name: listing.location || GEO.placename },
    },
    audience: {
      "@type": "Audience",
      audienceType: "People in Nigeria who need free pre-loved items",
      geographicArea: { "@type": "Country", name: GEO.country },
    },
  };

  if (listing.photos.length > 0) node.image = listing.photos.map(absoluteUrl);
  if (listing.createdAt) node.datePosted = listing.createdAt;

  // The estimated value is a *retail* figure, not a price — keep it out of
  // `offers.price` and label it, or the markup claims the item costs thousands
  // when it is actually free.
  if (listing.estimatedValue > 0) {
    node.additionalProperty = [
      {
        "@type": "PropertyValue",
        name: "Estimated retail value",
        value: `${listing.valueCurrency} ${listing.estimatedValue}`,
      },
      {
        "@type": "PropertyValue",
        name: "Pickup location",
        value: listing.location,
      },
    ];
  }

  return node;
}

/** Q&A markup — the shape generative engines lift verbatim. */
export function faqJsonLd(faqs: Array<{ question: string; answer: string }>): JsonLdNode {
  return {
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  };
}

/**
 * Wrap nodes in a `@graph` so several entities share one script tag instead of
 * three — matters on item pages, where every byte is on the critical path.
 */
export function jsonLdGraph(nodes: JsonLdNode[]): JsonLdNode {
  return { "@context": "https://schema.org", "@graph": nodes };
}
