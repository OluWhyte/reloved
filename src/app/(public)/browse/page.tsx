import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import BrowseContent from "./browse-content";

export const metadata: Metadata = pageMetadata({
  title: "Browse Free Items",
  path: "/browse",
  description:
    "Browse pre-loved items listed for free across Nigeria. Furniture, clothes, electronics and more — claim what you need, at no cost.",
  keywords: ["free furniture Lagos", "free clothes Nigeria", "second hand items Lagos"],
});

export default function Page() {
  return <BrowseContent />;
}
