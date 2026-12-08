/**
 * Repairs claim/listing rows that disagree, written before the FCFS lock and
 * admin `markDelivered` used the service-role client.
 *
 * Two bugs left permanent evidence in the database:
 *
 *   1. `POST /api/claims` locked the *claim* as the recipient and then tried to
 *      lock the *listing* as the recipient too. RLS only lets the donor update a
 *      listing, so that second write silently changed zero rows: a `locked`
 *      claim ended up sitting on an `available` listing, which every later
 *      claimer then hit the one-locked-claim-per-listing index on.
 *   2. An admin `markDelivered` could flip the claim to `delivered` while the
 *      listing write was refused, leaving a delivered handover on a listing that
 *      was still `locked`.
 *
 * This script re-derives the listing side from the claim, which is the record
 * that actually succeeded, so it is safe to re-run: a repaired row no longer
 * matches either rule. It only reads and writes through the service role.
 *
 *   node scripts/reconcile-claims.mjs            # dry run, prints the diff
 *   node scripts/reconcile-claims.mjs --apply    # writes the repairs
 *
 * Needs a .env.local with NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.
 */
import fs from "node:fs";

const APPLY = process.argv.includes("--apply");
const env = Object.fromEntries(
  fs
    .readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1)];
    })
);
const URL_ = env.NEXT_PUBLIC_SUPABASE_URL;
const SR = env.SUPABASE_SERVICE_ROLE_KEY;
if (!URL_ || !SR) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required");

const OPEN = ["locked", "paid", "pickup_confirmed", "in_transit"];
const DONE = ["delivered", "story_shared"];
const headers = { apikey: SR, Authorization: `Bearer ${SR}`, "Content-Type": "application/json" };
const get = (path) => fetch(`${URL_}/rest/v1/${path}`, { headers }).then((r) => r.json());
const patch = (path, body) =>
  fetch(`${URL_}/rest/v1/${path}`, { method: "PATCH", headers: { ...headers, Prefer: "return=representation" }, body: JSON.stringify(body) })
    .then(async (r) => ({ ok: r.ok, body: r.ok ? await r.json() : await r.text() }));

const claims = await get("claims?select=id,status,listing_id,recipient_name,is_chosen,locked_at,delivered_at");
const listings = Object.fromEntries((await get("listings?select=id,title,status,locked_claim_id,locked_by_name,locked_at,delivered_at")).map((l) => [l.id, l]));

const plan = [];

for (const claim of claims) {
  const listing = listings[claim.listing_id];
  if (!listing) {
    console.log(`SKIP  claim ${claim.id}: listing ${claim.listing_id} no longer exists`);
    continue;
  }

  // 1. A handover that was confirmed never reached the listing.
  if (DONE.includes(claim.status) && listing.status !== "delivered") {
    plan.push({
      claim,
      listing,
      reason: `${claim.status} claim on a listing that is still ${listing.status}`,
      body: { status: "delivered", delivered_at: claim.delivered_at ?? new Date().toISOString() },
    });
    continue;
  }

  // 2. An open handover whose listing never got locked (the RLS no-op).
  //    A `pending` claim on an available listing is normal — manual listings are
  //    meant to collect several — so only a chosen/locked claim implies a lock.
  const shouldBeLocked = OPEN.includes(claim.status) && (claim.is_chosen || claim.status === "locked");
  if (shouldBeLocked && listing.status === "available") {
    plan.push({
      claim,
      listing,
      reason: `${claim.status} claim on a listing that is still available`,
      body: {
        status: "locked",
        locked_claim_id: claim.id,
        locked_by_name: claim.recipient_name ?? listing.locked_by_name ?? null,
        locked_at: claim.locked_at ?? new Date().toISOString(),
      },
    });
  }
}

if (plan.length === 0) {
  console.log("nothing to reconcile — every claim agrees with its listing");
  process.exit(0);
}

for (const step of plan) {
  console.log(`${APPLY ? "FIX " : "WOULD FIX"}  "${step.listing.title}" (${step.listing.id}) — ${step.reason}`);
  console.log(`          -> ${JSON.stringify(step.body)}`);
  if (!APPLY) continue;
  const res = await patch(`listings?id=eq.${step.listing.id}`, step.body);
  if (!res.ok) {
    console.error(`          !! failed: ${res.body}`);
    process.exitCode = 1;
  }
}

console.log(`\n${plan.length} ${plan.length === 1 ? "row" : "rows"} ${APPLY ? "repaired" : "would be repaired — re-run with --apply"}`);
