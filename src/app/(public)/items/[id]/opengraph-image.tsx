import { ImageResponse } from "next/og";
import { BRAND_DOMAIN, BRAND_NAME, BRAND_TAGLINE } from "@/lib/brand";
import { getPublicListing } from "@/lib/public-listing";

/**
 * The share card for one item.
 *
 * A shared item link is the most common way Reloved reaches a new person, so
 * the preview has to show *the thing* — its photo, its title, where it is —
 * not a generic logo card. Next.js serves this file at
 * `/items/<id>/opengraph-image` and injects the `og:image` / `twitter:image`
 * tags for the page automatically.
 */
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = `A pre-loved item listed for free on ${BRAND_NAME}`;

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const MAX_PHOTO_BYTES = 6_000_000;
/** Card photo slot, in pixels — the left half of a 1200×630 card. */
const PHOTO_W = 520;
const PHOTO_H = 630;

/** Trim to a length that fits the card without shrinking the type below legibility. */
function clamp(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
}

/**
 * Fetch a listing photo and hand it to the card as a JPEG data URI.
 *
 * Two things are going on here:
 *
 * - **Only our own public storage bucket is allowed.** Without that check this
 *   route would be an open image proxy: anyone who could get a URL into a
 *   listing's `photos` array could make our domain fetch arbitrary hosts.
 * - **Everything is re-encoded.** Uploads are stored as WebP, and the renderer
 *   behind `ImageResponse` (resvg) cannot decode WebP — passing the original
 *   through produces a silent blank rectangle. `sharp` resizes to the slot and
 *   re-encodes as JPEG, which also caps the response size.
 *
 * `sharp` ships as Next.js' own optional dependency (it powers `next/image`), so
 * it is loaded lazily and defensively: on a platform where it is unavailable
 * the card simply falls back to the text layout rather than 500ing.
 */
async function cardPhoto(url: string | undefined): Promise<string | null> {
  if (!url || !SUPABASE_URL) return null;
  if (!url.startsWith(`${SUPABASE_URL}/storage/v1/object/public/`)) return null;

  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "";
    if (!type.startsWith("image/")) return null;
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength === 0 || bytes.byteLength > MAX_PHOTO_BYTES) return null;

    try {
      const { default: sharp } = await import("sharp");
      const jpeg = await sharp(Buffer.from(bytes))
        .resize(PHOTO_W, PHOTO_H, { fit: "cover", position: "attention" })
        .jpeg({ quality: 82, mozjpeg: true })
        .toBuffer();
      return `data:image/jpeg;base64,${jpeg.toString("base64")}`;
    } catch {
      // No sharp (or an image it cannot read). Fall through to the original
      // bytes — a PNG/JPEG still renders, WebP will not, and either way the
      // text card below is intact.
      if (type === "image/png" || type === "image/jpeg") {
        return `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
      }
      return null;
    }
  } catch {
    // A missing or unreachable photo must never break the preview.
    return null;
  }
}

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const listing = await getPublicListing(id);
  const photo = await cardPhoto(listing?.photos[0]);

  const title = listing ? clamp(listing.title, 64) : BRAND_TAGLINE;
  const facts = listing
    ? [listing.location, listing.condition, listing.category].filter(Boolean).join("  ·  ")
    : "Lagos · Nigeria";
  const host = BRAND_DOMAIN.replace(/^https?:\/\//, "");

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          backgroundColor: "#1c1917",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        {photo && (
          <img
            src={photo}
            alt=""
            width={520}
            height={630}
            style={{ objectFit: "cover", width: "520px", height: "630px" }}
          />
        )}

        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "64px",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div
              style={{
                fontSize: "24px",
                letterSpacing: "6px",
                color: "#a8a29e",
                textTransform: "uppercase",
              }}
            >
              {listing ? BRAND_NAME : `${BRAND_NAME} · Free pre-loved`}
            </div>
            <div
              style={{
                marginTop: "28px",
                fontSize: photo ? "58px" : "68px",
                fontWeight: 900,
                lineHeight: 1.1,
                letterSpacing: "-1px",
              }}
            >
              {title}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex" }}>
              <div
                style={{
                  backgroundColor: "#ffffff",
                  color: "#1c1917",
                  fontSize: "26px",
                  fontWeight: 700,
                  padding: "10px 28px",
                  borderRadius: "999px",
                }}
              >
                {listing ? "Free to claim" : "Free to give, free to claim"}
              </div>
            </div>
            <div style={{ marginTop: "22px", fontSize: "26px", color: "#d6d3d1" }}>{facts}</div>
            <div style={{ marginTop: "8px", fontSize: "22px", color: "#78716c" }}>{host}</div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      headers: {
        // Let chat clients and social crawlers reuse the card for a day, and
        // serve stale while it re-renders.
        "cache-control": "public, max-age=0, s-maxage=86400, stale-while-revalidate=604800",
      },
    }
  );
}
