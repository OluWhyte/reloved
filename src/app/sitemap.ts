import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import { BRAND_DOMAIN } from "@/lib/brand";
import { listingPath } from "@/lib/seo";
import { createAnonClient } from "@/lib/supabase/server";

/** Pages that always exist, in priority order. */
const STATIC_ROUTES: MetadataRoute.Sitemap = [
  { url: BRAND_DOMAIN, changeFrequency: "daily", priority: 1 },
  { url: `${BRAND_DOMAIN}/browse`, changeFrequency: "daily", priority: 0.9 },
  { url: `${BRAND_DOMAIN}/how-it-works`, changeFrequency: "monthly", priority: 0.8 },
  { url: `${BRAND_DOMAIN}/impact`, changeFrequency: "weekly", priority: 0.7 },
  { url: `${BRAND_DOMAIN}/list`, changeFrequency: "monthly", priority: 0.7 },
  { url: `${BRAND_DOMAIN}/signup`, changeFrequency: "monthly", priority: 0.6 },
  { url: `${BRAND_DOMAIN}/donate`, changeFrequency: "monthly", priority: 0.5 },
];

/** Google's per-file limit is 50k URLs; well beyond what Reloved needs today. */
const MAX_LISTING_URLS = 5_000;

/**
 * `/sitemap.xml`
 *
 * Lists the static pages plus every item that is publicly available right now,
 * so a newly listed sofa is discoverable the same day instead of waiting for a
 * crawl of `/browse`.
 *
 * Items still awaiting admin review are excluded — indexing a guest listing
 * before a moderator has seen it would defeat the quarantine.
 *
 * `use cache` + `cacheLife('hours')`: the sitemap is prerendered and refreshed
 * on a schedule rather than querying Postgres on every crawler hit (with Cache
 * Components, both an uncached read and `new Date()` force a per-request
 * render).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLife("hours");

  const supabase = createAnonClient();
  const { data } = await supabase
    .from("listings")
    .select("id, created_at, updated_at")
    .eq("status", "available")
    // `IS NOT TRUE` covers both `false` and legacy rows where the flag is null,
    // so an old listing can never slip into the index unreviewed.
    .not("needs_review", "is", true)
    .order("created_at", { ascending: false })
    .limit(MAX_LISTING_URLS);

  const items: MetadataRoute.Sitemap = (data ?? []).map((row) => ({
    url: `${BRAND_DOMAIN}${listingPath(String(row.id))}`,
    lastModified: new Date(String(row.updated_at ?? row.created_at ?? Date.now())),
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  return [...STATIC_ROUTES, ...items];
}
