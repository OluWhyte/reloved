/**
 * Empties the database and both storage buckets so the project can be tested
 * from real, hand-made data instead of months of fixtures.
 *
 * What it removes (in this order, so foreign keys never fight back):
 *
 *   0. closed journeys    — via public.purge_closed_handovers(): a listing whose
 *                           handover finished, and the claim that recorded it,
 *                           are refused by the delete guards added in
 *                           20250114000000_protect_completed_handovers.sql.
 *                           The purge helper is the only way through, so it
 *                           goes first. On a database without that migration
 *                           the RPC is missing and this step is skipped.
 *   1. thank_stories      — the Impact Wall posts
 *   2. claims             — every claim in every state
 *   3. listings           — every listing, which cascades its claims anyway
 *   4. guest_listings     — the quarantine table, promoted or not
 *   5. auth users         — except admins (and any `--keep` address). This no
 *                           longer takes their listings with them: since
 *                           20250115000000 an account deletion *unlinks* its
 *                           listings and claims instead of cascading, so steps
 *                           2 and 3 are what actually empty those tables and
 *                           this one only removes logins. Each deleted account
 *                           leaves a row in public.account_deletions.
 *   6. account_deletions  — the audit rows that step 5 itself just wrote
 *                           (20250115000000), so a reset does not leave a
 *                           trail describing the reset
 *   7. storage objects    — `listings` (public photos) and `guest-uploads`
 *                           (staged guest photos), walked recursively
 *
 * Dry run by default — it prints the counts and the accounts it would delete
 * and touches nothing:
 *
 *   node scripts/reset-data.mjs
 *   node scripts/reset-data.mjs --apply
 *   node scripts/reset-data.mjs --apply --keep me@example.com,other@example.com
 *   node scripts/reset-data.mjs --apply --no-keep-admins --keep-storage
 *
 * Needs a .env.local with NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.
 * There is no undo: this is a hard delete, not a soft one.
 */
import fs from "node:fs";

const args = process.argv.slice(2);
const APPLY = args.includes("--apply");
const KEEP_ADMINS = !args.includes("--no-keep-admins");
const KEEP_STORAGE = args.includes("--keep-storage");
const keepArg = args.find((a) => a.startsWith("--keep="));
const KEEP_EMAILS = new Set(
  (keepArg ? keepArg.slice("--keep=".length) : "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
);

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

const headers = { apikey: SR, Authorization: `Bearer ${SR}`, "Content-Type": "application/json" };
const rest = (path, init = {}) => fetch(`${URL_}/rest/v1/${path}`, { headers, ...init });

async function count(table) {
  const res = await rest(`${table}?select=id`, { headers: { ...headers, Prefer: "count=exact", Range: "0-0" } });
  if (!res.ok) return `error ${res.status}`;
  return Number(res.headers.get("content-range")?.split("/")[1] ?? 0);
}

async function wipe(table) {
  const res = await rest(`${table}?id=not.is.null`, { method: "DELETE" });
  if (!res.ok) throw new Error(`DELETE ${table}: ${res.status} ${await res.text()}`);
}

/** Every storage object path under `prefix`, walked breadth-first. */
async function listObjects(bucket, prefix = "") {
  const out = [];
  const queue = [prefix];
  while (queue.length) {
    const dir = queue.shift();
    const res = await fetch(`${URL_}/storage/v1/object/list/${bucket}`, {
      method: "POST",
      headers,
      body: JSON.stringify({ prefix: dir, limit: 1000, offset: 0 }),
    });
    if (!res.ok) {
      const body = await res.text();
      // A missing bucket is not an error — there is simply nothing to delete.
      if (/not found|does not exist/i.test(body)) return out;
      throw new Error(`list ${bucket}/${dir}: ${res.status} ${body}`);
    }
    for (const entry of await res.json()) {
      const path = dir ? `${dir}/${entry.name}` : entry.name;
      if (entry.id === null) queue.push(path);
      else out.push(path);
    }
  }
  return out;
}

const TABLES = ["thank_stories", "claims", "listings", "guest_listings"];
const BUCKETS = ["listings", "guest-uploads"];

// The account-deletion audit trail (20250115000000) is emptied too, but not
// with the tables above: deleting an auth user is what creates these rows, so
// the wipe has to happen after the users are gone.
const countAuditRows = async () => {
  const res = await fetch(`${URL_}/rest/v1/account_deletions?select=id&limit=1000`, { headers });
  if (!res.ok) return null; // table missing on a database that predates the migration
  return (await res.json()).length;
};

// ── Inventory ────────────────────────────────────────────────────────────────
const before = {};
for (const t of TABLES) before[t] = await count(t);
const auditBefore = await countAuditRows();

const authUsers = [];
for (let page = 1; page <= 50; page++) {
  const batch = await fetch(`${URL_}/auth/v1/admin/users?page=${page}&per_page=200`, { headers }).then((r) => r.json());
  const list = batch.users ?? [];
  authUsers.push(...list);
  if (list.length < 200) break;
}
const profiles = await rest("profiles?select=id,role").then((r) => r.json());
const roleById = new Map(profiles.map((p) => [p.id, p.role]));

const doomedUsers = authUsers.filter((u) => {
  const email = (u.email ?? "").toLowerCase();
  if (KEEP_EMAILS.has(email)) return false;
  if (KEEP_ADMINS && roleById.get(u.id) === "admin") return false;
  return true;
});
const keptUsers = authUsers.filter((u) => !doomedUsers.includes(u));

const objects = {};
for (const b of BUCKETS) objects[b] = await listObjects(b);
const objectTotal = Object.values(objects).reduce((n, o) => n + o.length, 0);

console.log(APPLY ? "RESETTING\n" : "DRY RUN — nothing will be deleted\n");
console.log("─".repeat(66));
for (const t of TABLES) console.log(`  ${t.padEnd(16)} ${before[t]}`);
if (auditBefore !== null) console.log(`  ${"account_deletions".padEnd(16)} ${auditBefore}`);
console.log(`  ${"auth users".padEnd(16)} ${authUsers.length}  (delete ${doomedUsers.length}, keep ${keptUsers.length})`);
for (const [bucket, list] of Object.entries(objects)) console.log(`  ${("storage:" + bucket).padEnd(16)} ${list.length}`);
console.log("─".repeat(66));
console.log(`  keep: ${keptUsers.map((u) => `${u.email}${roleById.get(u.id) === "admin" ? " (admin)" : ""}`).join(", ") || "nobody"}`);
if (doomedUsers.length) console.log(`  delete: ${doomedUsers.map((u) => u.email).join(", ")}`);
if (KEEP_STORAGE) console.log("  storage: kept (--keep-storage)");
console.log("");

if (!APPLY) {
  console.log(`dry run: ${TABLES.length} tables, ${doomedUsers.length} users and ${objectTotal} photos would be deleted`);
  console.log("re-run with --apply to do it");
  process.exit(0);
}

// ── Delete ───────────────────────────────────────────────────────────────────
// A closed journey is protected against deletion row by row (see
// 20250114000000_protect_completed_handovers.sql), so it is purged first. The
// RPC is missing on a database that predates that migration: the wipe below
// then does the whole job on its own, exactly as it used to.
const purge = await fetch(`${URL_}/rest/v1/rpc/purge_closed_handovers`, { method: "POST", headers, body: "{}" });
if (purge.ok) {
  console.log(`purged ${await purge.json()} closed handover listing(s)`);
}

for (const t of TABLES) {
  await wipe(t);
  console.log(`cleared ${t}`);
}

for (const u of doomedUsers) {
  const res = await fetch(`${URL_}/auth/v1/admin/users/${u.id}`, { method: "DELETE", headers });
  if (!res.ok && res.status !== 404) throw new Error(`delete user ${u.email}: ${res.status} ${await res.text()}`);
}
console.log(`deleted ${doomedUsers.length} auth users (profiles cascade)`);

// Every one of those deletions just wrote an audit row (20250115000000), and
// this script exists to leave nothing behind, so the trail of the reset itself
// goes too. A real, hand-made deletion should be read on /admin/users instead.
const wipedAudit = await fetch(`${URL_}/rest/v1/account_deletions?deleted_at=not.is.null`, {
  method: "DELETE",
  headers,
});
if (wipedAudit.ok) console.log("cleared account_deletions (the reset's own audit trail)");

if (!KEEP_STORAGE) {
  for (const [bucket, list] of Object.entries(objects)) {
    for (let i = 0; i < list.length; i += 100) {
      const chunk = list.slice(i, i + 100);
      const res = await fetch(`${URL_}/storage/v1/object/${bucket}`, {
        method: "DELETE",
        headers,
        body: JSON.stringify({ prefixes: chunk }),
      });
      if (!res.ok) throw new Error(`delete objects ${bucket}: ${res.status} ${await res.text()}`);
    }
    console.log(`deleted ${list.length} objects from ${bucket}`);
  }
}

// ── Verify ───────────────────────────────────────────────────────────────────
const after = {};
for (const t of TABLES) after[t] = await count(t);
const remainingUsers = await fetch(`${URL_}/auth/v1/admin/users?page=1&per_page=200`, { headers }).then((r) => r.json());
const leftoverRows = Object.entries(after).filter(([, n]) => n !== 0);
const leftoverUsers = (remainingUsers.users ?? []).length;
const auditAfter = await countAuditRows();
console.log("");
console.log("─".repeat(66));
for (const t of TABLES) console.log(`  ${t.padEnd(16)} ${after[t]}`);
if (auditAfter !== null) console.log(`  ${"account_deletions".padEnd(16)} ${auditAfter}`);
console.log(`  ${"auth users".padEnd(16)} ${leftoverUsers}`);
const dirty = leftoverRows.length > 0 || leftoverUsers !== keptUsers.length || (auditAfter ?? 0) !== 0;
console.log(
  dirty
    ? "\n⚠ something is left over — see the counts above"
    : "\ndatabase and storage are empty — ready to list for real"
);
process.exit(dirty ? 1 : 0);
