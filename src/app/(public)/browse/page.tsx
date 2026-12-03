import type { Metadata } from "next";
import BrowseContent from "./browse-content";

export const metadata: Metadata = {
  title: "Browse Free Items",
  description:
    "Browse pre-loved items listed for free across Nigeria. Furniture, clothes, electronics and more — claim what you need.",
  openGraph: {
    title: "Browse Free Items",
    description:
      "Browse pre-loved items listed for free across Nigeria. Furniture, clothes, electronics and more — claim what you need.",
  },
  twitter: {
    title: "Browse Free Items",
    description:
      "Browse pre-loved items listed for free across Nigeria. Furniture, clothes, electronics and more — claim what you need.",
  },
};

export default function Page() {
  return <BrowseContent />;
}
