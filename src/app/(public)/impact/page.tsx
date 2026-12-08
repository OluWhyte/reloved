import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import ImpactContent from "./impact-content";

export const metadata: Metadata = pageMetadata({
  title: "Impact Wall",
  path: "/impact",
  description:
    "See the real impact of Reloved — items delivered, value given away, and thank-you stories from recipients across Nigeria.",
  keywords: ["donation impact Nigeria", "giving stories Lagos"],
});

export default function Page() {
  return <ImpactContent />;
}
