import type { Metadata } from "next";
import SigninContent from "./signin-content";

export const metadata: Metadata = {
  title: "Sign In",
  description:
    "Sign in to your Reloved account to track listings, claims, and Reloved Points.",
  openGraph: {
    title: "Sign In",
    description:
      "Sign in to your Reloved account to track listings, claims, and Reloved Points.",
  },
  twitter: {
    title: "Sign In",
    description:
      "Sign in to your Reloved account to track listings, claims, and Reloved Points.",
  },
};

export default function Page() {
  return <SigninContent />;
}
