import type { MetadataRoute } from "next";
import { BRAND_DOMAIN } from "@/lib/brand";

/**
 * Routes that are private, transactional or machine-only. Crawling them wastes
 * budget and, for `/verify` and `/dashboard`, risks indexing someone's session
 * page.
 */
const PRIVATE_PATHS = ["/dashboard", "/admin", "/api/", "/verify"];

/**
 * Answer engines worth naming explicitly.
 *
 * They are already covered by `User-Agent: *`, but a named rule is the
 * documented way to opt into being quoted by assistants — and a named *deny*
 * would be the way to opt out. Reloved wants to be the answer to "where can I
 * get free furniture in Lagos", so these are allowed with the same private
 * paths excluded.
 */
const AI_CRAWLERS = [
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-User",
  "anthropic-ai",
  "PerplexityBot",
  "Perplexity-User",
  "Google-Extended",
  "Applebot-Extended",
  "CCBot",
  "Bingbot",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: PRIVATE_PATHS,
      },
      {
        userAgent: AI_CRAWLERS,
        allow: "/",
        disallow: PRIVATE_PATHS,
      },
    ],
    sitemap: `${BRAND_DOMAIN}/sitemap.xml`,
    // `Host` wants a bare hostname (no scheme) — it is a Yandex-era directive
    // and a full URL makes it invalid.
    host: BRAND_DOMAIN.replace(/^https?:\/\//, ""),
  };
}
