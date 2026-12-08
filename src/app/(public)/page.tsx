import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import { pageMetadata } from "@/lib/seo";
import Landing from "./landing";

// This page reads the session cookie, so it renders per request.
// With Cache Components, `instant = false` is the blocking-route opt-in
// (replaces force-dynamic).
export const instant = false;

// The one page that legitimately points its canonical at the apex domain.
export const metadata: Metadata = pageMetadata({ path: "/" });

export default async function HomePage() {
  // Signed-in users have no business on the marketing page —
  // they belong in the browse view.
  const supabase = await createSessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect("/browse");

  return <Landing />;
}
