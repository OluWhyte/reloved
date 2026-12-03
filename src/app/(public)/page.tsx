import { redirect } from "next/navigation";
import { createSessionClient } from "@/lib/supabase/server";
import Landing from "./landing";

// This page reads the session cookie, so it renders per request.
// With Cache Components, `instant = false` is the blocking-route opt-in
// (replaces force-dynamic).
export const instant = false;

export default async function HomePage() {
  // Signed-in users have no business on the marketing page —
  // they belong in the browse view.
  const supabase = await createSessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect("/browse");

  return <Landing />;
}
