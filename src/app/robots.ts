import type { MetadataRoute } from "next";
import { BRAND_DOMAIN } from "@/lib/brand";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Keep dashboard, admin, and API routes out of search indexes
        disallow: ["/dashboard", "/admin", "/api/", "/verify"],
      },
    ],
    sitemap: `${BRAND_DOMAIN}/sitemap.xml`,
  };
}
