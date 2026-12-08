/**
 * Server-side Cloudflare Turnstile verification.
 *
 * Turnstile tokens are single-use and short-lived, so they are verified at the
 * mutating endpoint itself (`POST /api/listings`) instead of in a separate
 * pre-flight call — verifying twice would burn the token and reject the real
 * write.
 *
 * Fail-closed policy: guest writes run through the service-role Supabase
 * client, so if `TURNSTILE_SECRET_KEY` is missing we refuse them in production
 * rather than silently accept unverified traffic. In development we allow them
 * with a warning so `npm run dev` works without Cloudflare keys.
 */
export type TurnstileResult =
  | { ok: true }
  | { ok: false; status: number; error: string };

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export async function verifyTurnstile(
  token: string | undefined,
  remoteIp?: string
): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY;

  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      console.error(
        "[turnstile] TURNSTILE_SECRET_KEY is not set — refusing unauthenticated writes."
      );
      return {
        ok: false,
        status: 503,
        error:
          "Guest listings are temporarily unavailable. Please create a free account to list your item.",
      };
    }
    console.warn(
      "[turnstile] TURNSTILE_SECRET_KEY is not set — skipping the bot check in development."
    );
    return { ok: true };
  }

  if (!token) {
    return { ok: false, status: 403, error: "Please complete the bot check." };
  }

  try {
    const body = new URLSearchParams({ secret, response: token });
    if (remoteIp && remoteIp !== "unknown") body.set("remoteip", remoteIp);

    const res = await fetch(VERIFY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });

    const data = (await res.json()) as { success: boolean; "error-codes"?: string[] };

    if (!data.success) {
      console.warn("[turnstile] verification failed:", data["error-codes"]);
      return {
        ok: false,
        status: 403,
        error: "Bot check failed. Please try again.",
      };
    }

    return { ok: true };
  } catch (err) {
    console.error("[turnstile] verification error:", err);
    return {
      ok: false,
      status: 503,
      error: "Could not verify the bot check. Please try again.",
    };
  }
}
