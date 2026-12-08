import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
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
