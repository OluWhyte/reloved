import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import SigninContent from "./signin-content";

// A sign-in form has nothing to rank for, and a stale copy of it in the index
// is worse than no copy at all.
export const metadata: Metadata = pageMetadata({
  title: "Sign In",
  path: "/signin",
  description:
    "Sign in to your Reloved account to track listings, claims and Reloved Points.",
  noIndex: true,
});

export default function Page() {
  return <SigninContent />;
}
