import { ImageResponse } from "next/og";
import { BRAND_NAME, BRAND_TAGLINE } from "@/lib/brand";

export const runtime = "edge";

export async function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "80px",
          backgroundColor: "#1c1917",
          fontFamily: "sans-serif",
        }}
      >
        {/* Wordmark */}
        <div
          style={{
            fontSize: "72px",
            fontWeight: 900,
            color: "#ffffff",
            letterSpacing: "-2px",
            lineHeight: 1,
            marginBottom: "24px",
          }}
        >
          {BRAND_NAME}
        </div>

        {/* Tagline */}
        <div
          style={{
            fontSize: "32px",
            fontWeight: 400,
            color: "#a8a29e",
            lineHeight: 1.3,
            maxWidth: "800px",
          }}
        >
          {BRAND_TAGLINE}
        </div>

        {/* Bottom pill */}
        <div
          style={{
            position: "absolute",
            bottom: "80px",
            left: "80px",
            display: "flex",
            gap: "16px",
          }}
        >
          {["Give", "Claim", "Thank"].map((word) => (
            <div
              key={word}
              style={{
                backgroundColor: "#292524",
                color: "#d6d3d1",
                borderRadius: "999px",
                padding: "10px 24px",
                fontSize: "20px",
                fontWeight: 600,
              }}
            >
              {word}
            </div>
          ))}
        </div>

        {/* Domain */}
        <div
          style={{
            position: "absolute",
            bottom: "88px",
            right: "80px",
            fontSize: "20px",
            color: "#57534e",
          }}
        >
          reloved.ng
        </div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
