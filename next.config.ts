import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,

  // Redirect www → apex domain (canonical)
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www.reloved.ng" }],
        destination: "https://reloved.ng/:path*",
        permanent: true,
      },
    ];
  },

  /**
   * Chat clients that read the first response and never run JavaScript get a
   * blocking render, so the Open Graph tags are in `<head>` when they arrive.
   *
   * Next.js already blocks for WhatsApp, Facebook, LinkedIn, Slack, Discord,
   * Twitter, Bing and the Google crawlers. The list below is that default plus
   * the preview fetchers Next does not know about (Telegram, Viber, LINE,
   * Pinterest, Mastodon, Bluesky) — setting this option *replaces* the default,
   * which is why every entry is spelled out.
   */
  htmlLimitedBots:
    /[\w-]-Google|Google-[\w-]|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight|TelegramBot|Telegram|Viber|Line\/|Pinterest|Mastodon|Bluesky|Embedly|Iframely/i,

  images: {
    remotePatterns: [
      {
        // Supabase Storage — uploaded listing photos
        protocol: "https",
        hostname: "vvbvsrjfbxwuypahsjwt.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
      {
        // Supabase Storage — short-lived signed URLs for staged guest photos
        // in the private bucket (admin review only)
        protocol: "https",
        hostname: "vvbvsrjfbxwuypahsjwt.supabase.co",
        pathname: "/storage/v1/object/sign/**",
      },
      {
        // Cloudinary — popular image CDN
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
      {
        // Imgur — common image sharing
        protocol: "https",
        hostname: "i.imgur.com",
      },
    ],
    // Sizes served to the browser — covers mobile, tablet, desktop
    deviceSizes: [390, 640, 828, 1080, 1200],
    imageSizes: [64, 128, 256, 384],
    formats: ["image/webp"],
    minimumCacheTTL: 60 * 60 * 24 * 30, // 30 days
  },
};

export default nextConfig;
