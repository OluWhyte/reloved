import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import ListContent from "./list-content";

export const metadata: Metadata = pageMetadata({
  title: "List an Item",
  path: "/list",
  description:
    "List your pre-loved item for free on Reloved. No fees, no commissions and no account needed — just give what you don't need.",
  keywords: ["donate items Lagos", "give away furniture free", "where to donate used items Nigeria"],
});

export default function Page() {
  return <ListContent />;
}
