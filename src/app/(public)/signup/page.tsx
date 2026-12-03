import type { Metadata } from "next";
import SignupContent from "./signup-content";

export const metadata: Metadata = {
  title: "Sign Up Free",
  description:
    "Create a free Reloved account to list items, claim for free, and earn karma points.",
  openGraph: {
    title: "Sign Up Free",
    description:
      "Create a free Reloved account to list items, claim for free, and earn karma points.",
  },
  twitter: {
    title: "Sign Up Free",
    description:
      "Create a free Reloved account to list items, claim for free, and earn karma points.",
  },
};

export default function Page() {
  return <SignupContent />;
}
