import type { Metadata } from "next";
import ListContent from "./list-content";

export const metadata: Metadata = {
  title: "List an Item",
  description:
    "List your pre-loved item for free on Reloved. No fees, no commissions — just give what you don't need.",
  openGraph: {
    title: "List an Item",
    description:
      "List your pre-loved item for free on Reloved. No fees, no commissions — just give what you don't need.",
  },
  twitter: {
    title: "List an Item",
    description:
      "List your pre-loved item for free on Reloved. No fees, no commissions — just give what you don't need.",
  },
};

export default function Page() {
  return <ListContent />;
}
