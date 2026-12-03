import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createSessionClient } from "@/lib/supabase/server";
import Landing from "./landing";

export default async function HomePage() {
  // This page reads the session cookie, so it must render per request.
  // With Cache Components, connection() replaces force-dynamic.
  await connection();

  // Signed-in users have no business on the marketing page —
  // they belong in the browse view.
  const supabase = await createSessionClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) redirect("/browse");

  return <Landing />;
}
