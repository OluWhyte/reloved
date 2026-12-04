import type { Metadata } from "next";
import SignupContent from "./signup-content";

export const metadata: Metadata = {
  title: "Sign Up Free",
  description:
    "Create a free Reloved account to list items, claim for free, and earn Reloved Points.",
  openGraph: {
    title: "Sign Up Free",
    description:
      "Create a free Reloved account to list items, claim for free, and earn Reloved Points.",
  },
  twitter: {
    title: "Sign Up Free",
    description:
      "Create a free Reloved account to list items, claim for free, and earn Reloved Points.",
  },
};

export default function Page() {
  return <SignupContent />;
}
