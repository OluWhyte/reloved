/**
 * Minimal in-memory fixed-window rate limiter.
 *
 * It exists to slow down the unauthenticated (guest) write paths, which run
 * through the service-role Supabase client and are otherwise only gated by a
 * Turnstile token. Buckets live in module scope, so this is a per-process
 * brake — a best-effort guard on Vercel, not a hard global quota. Move the
 * buckets into Postgres or Redis if you need an exact, cluster-wide limit.
 */
type Hit = { count: number; resetAt: number };

const buckets = new Map<string, Hit>();
const MAX_KEYS = 5_000;

export type RateLimitResult =
  | { ok: true }
  | { ok: false; retryAfter: number };

/**
 * Best-effort client IP for rate-limit keys.
 *
 * `x-forwarded-for` is client-controllable when the app is exposed directly,
 * which is fine for a throttle (worst case an attacker rotates the header and
 * lands in a fresh bucket — the Turnstile check still applies).
 */
export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip") ?? req.headers.get("cf-connecting-ip") ?? "unknown";
}

/**
 * Count one hit against `key`. Returns `{ ok: false, retryAfter }` (seconds)
 * once `limit` hits happened inside the current `windowMs` window.
 */
export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const hit = buckets.get(key);

  if (!hit || hit.resetAt <= now) {
    if (buckets.size >= MAX_KEYS) buckets.clear();
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true };
  }

  if (hit.count >= limit) {
    return { ok: false, retryAfter: Math.ceil((hit.resetAt - now) / 1000) };
  }

  hit.count += 1;
  return { ok: true };
}
