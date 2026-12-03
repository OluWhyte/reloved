import type { Metadata } from "next";
import SigninContent from "./signin-content";

export const metadata: Metadata = {
  title: "Sign In",
  description:
    "Sign in to your Reloved account to track listings, claims, and karma points.",
  openGraph: {
    title: "Sign In",
    description:
      "Sign in to your Reloved account to track listings, claims, and karma points.",
  },
  twitter: {
    title: "Sign In",
    description:
      "Sign in to your Reloved account to track listings, claims, and karma points.",
  },
};

export default function Page() {
  return <SigninContent />;
}
