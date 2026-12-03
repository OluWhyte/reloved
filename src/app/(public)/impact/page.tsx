import type { Metadata } from "next";
import ImpactContent from "./impact-content";

export const metadata: Metadata = {
  title: "Impact Wall",
  description:
    "See the real impact of Reloved — items delivered, value given, and thank-you stories from recipients across Nigeria.",
  openGraph: {
    title: "Impact Wall",
    description:
      "See the real impact of Reloved — items delivered, value given, and thank-you stories from recipients across Nigeria.",
  },
  twitter: {
    title: "Impact Wall",
    description:
      "See the real impact of Reloved — items delivered, value given, and thank-you stories from recipients across Nigeria.",
  },
};

export default function Page() {
  return <ImpactContent />;
}
