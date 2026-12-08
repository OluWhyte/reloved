import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import SignupContent from "./signup-content";

export const metadata: Metadata = pageMetadata({
  title: "Sign Up Free",
  path: "/signup",
  description:
    "Create a free Reloved account to list items, claim for free, and earn Reloved Points.",
  keywords: ["free account Nigeria marketplace", "join Reloved"],
});

export default function Page() {
  return <SignupContent />;
}
