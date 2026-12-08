// A tiny PostgREST + GoTrue + Storage stand-in, so the guest-quarantine flow can
// be exercised without touching a real Supabase project (or needing the
// migrations applied). Used only by scripts/guest-quarantine-check.mjs.
//
// It is a *contract* double, not a database: it implements the handful of
// endpoints those routes call, echoes back the RPC arguments it receives (so the
// check can assert on them) and keeps everything in memory.
import http from "node:http";
import { randomUUID } from "node:crypto";

export const ADMIN_ID = "11111111-2222-3333-4444-555555555555";
export const ADMIN_TOKEN = "admin-token";
export const DONOR_ID = "99999999-8888-7777-6666-555555555555";
export const DONOR_TOKEN = "donor-token";

export function createState() {
  const now = new Date().toISOString();
  const row = (n, extra) => ({
    id: `aaaaaaaa-0000-0000-0000-00000000000${n}`,
    donor_name: `Donor ${n}`,
    donor_phone: `+234800000000${n}`,
    donor_email: null,
    title: `Item ${n}`,
    description: "",
    category: "Other",
    condition: "Good",
    location: "Lagos",
    origin_story: "",
    photos: [],
    estimated_value: 1000,
    value_currency: "NGN",
    selection_method: "fcfs",
    delivery_code: `${n}${n}${n}${n}${n}${n}`,
    review_status: "pending",
    promoted_listing_id: null,
    reviewed_at: null,
    created_at: now,
    ...extra,
  });

  return {
    guestRows: [
      row(1, { donor_name: "Ada", donor_email: "ada@example.com", title: "Two-seater sofa",
        category: "Furniture", photos: ["guest-uploads/guest/a.jpg", "guest-uploads/guest/b.jpg"] }),
      row(2, { title: "Broken photo item", photos: ["guest-uploads/guest/missing.jpg"] }),
      row(3, { title: "Rejectable item", photos: ["guest-uploads/guest/c.jpg"] }),
      row(4, { title: "Already promoted", review_status: "promoted",
        promoted_listing_id: "bbbbbbbb-0000-0000-0000-000000000004", reviewed_at: now }),
      row(5, { title: "Already rejected", review_status: "rejected",
        photos: ["guest-uploads/guest/d.jpg"], reviewed_at: now }),
    ],
    listings: [],
    rpcCalls: [],
    storageOps: [],
  };
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
  });
}

function send(res, status, body, headers = {}) {
  const payload = Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(payload);
}

/** PostgREST returns an object when the client asked for one (.single()). */
function sendRows(req, res, rows) {
  const wantsObject = String(req.headers.accept ?? "").includes("pgrst.object");
  if (!wantsObject) return send(res, 200, rows);
  if (rows.length === 1) return send(res, 200, rows[0]);
  return send(res, 406, {
    code: "PGRST116",
    message: "JSON object requested, multiple (or no) rows returned",
    details: `Results contain ${rows.length} rows`,
  });
}

export function startStub(port) {
  const state = createState();
  const base = `http://localhost:${port}`;

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, base);
    const p = url.pathname;
    const raw = await readBody(req);
    let body = {};
    try { body = raw.length ? JSON.parse(raw.toString()) : {}; } catch { body = {}; }

    // ── debug ────────────────────────────────────────────────────────────────
    if (p === "/__state") return send(res, 200, state);

    // ── auth ─────────────────────────────────────────────────────────────────
    if (p === "/auth/v1/user") {
      const authz = String(req.headers.authorization ?? "");
      if (authz === `Bearer ${ADMIN_TOKEN}`) {
        return send(res, 200, {
          id: ADMIN_ID, email: "admin@reloved.test", aud: "authenticated",
          role: "authenticated", user_metadata: { name: "Admin" },
        });
      }
      if (authz === `Bearer ${DONOR_TOKEN}`) {
        return send(res, 200, {
          id: DONOR_ID, email: "donor@reloved.test", aud: "authenticated",
          role: "authenticated", user_metadata: { name: "Donor" },
        });
      }
      return send(res, 401, { message: "invalid claim: missing sub claim" });
    }
    if (p.startsWith("/auth/v1/token")) {
      return send(res, 400, { error: "invalid_grant", error_description: "stub" });
    }

    // ── storage ──────────────────────────────────────────────────────────────
    if (p.startsWith("/storage/v1/object/sign/")) {
      const bucket = p.split("/")[5];
      const paths = Array.isArray(body.paths) ? body.paths : [];
      state.storageOps.push({ op: "sign", bucket, paths });
      return send(res, 200, paths.map((path) => ({
        error: null,
        path,
        signedURL: `/object/sign/${bucket}/${path}?token=stub`,
      })));
    }
    if (p.startsWith("/storage/v1/object/")) {
      // Two shapes: /object/{bucket}/{path} for upload/download/delete and
      // /object/{kind}/{bucket}/{path} for sign|public|authenticated.
      const parts = p.split("/");
      const kindish = parts[4] ?? "";
      const hasKind = kindish === "public" || kindish === "authenticated";
      const bucket = hasKind ? parts[5] : parts[4];
      const objectPath = parts.slice(hasKind ? 6 : 5).join("/");

      if (req.method === "DELETE" && !objectPath) {
        state.storageOps.push({ op: "delete", bucket, paths: body.prefixes ?? [] });
        return send(res, 200, []);
      }
      if (req.method === "POST") {
        state.storageOps.push({ op: "upload", bucket, path: objectPath });
        return send(res, 200, { Key: `${bucket}/${objectPath}`, Id: randomUUID() });
      }
      if (req.method === "GET") {
        state.storageOps.push({ op: "download", bucket, path: objectPath });
        if (objectPath.includes("missing")) {
          return send(res, 404, { statusCode: "404", error: "not_found", message: "Object not found" });
        }
        return send(res, 200, Buffer.from("fake-image-bytes"), { "content-type": "image/jpeg" });
      }
    }

    // ── RPC ─────────────────────────────────────────────────────────────────
    if (p.startsWith("/rest/v1/rpc/")) {
      const fn = p.slice("/rest/v1/rpc/".length);
      state.rpcCalls.push({ fn, args: body });

      if (fn === "promote_guest_listing") {
        const row = state.guestRows.find((r) => r.id === body.p_guest_id);
        if (!row) {
          return send(res, 404, { code: "P0002", message: `guest listing ${body.p_guest_id} not found`, details: null, hint: null });
        }
        if (row.review_status === "promoted" && row.promoted_listing_id) {
          return send(res, 200, row.promoted_listing_id);
        }
        if (row.review_status !== "pending") {
          return send(res, 400, { code: "P0001", message: `guest listing ${body.p_guest_id} is already ${row.review_status}`, details: null, hint: null });
        }
        const listingId = randomUUID();
        state.listings.push({
          id: listingId,
          donor_id: null,
          donor_name: row.donor_name,
          donor_phone: null,
          donor_email: null,
          delivery_code: null,
          guest_listing_id: row.id,
          title: row.title,
          photos: Array.isArray(body.p_photos) ? body.p_photos : row.photos,
          status: "available",
          needs_review: false,
        });
        row.review_status = "promoted";
        row.promoted_listing_id = listingId;
        row.reviewed_at = new Date().toISOString();
        return send(res, 200, listingId);
      }

      if (fn === "reject_guest_listing") {
        const row = state.guestRows.find((r) => r.id === body.p_guest_id);
        if (!row || row.review_status !== "pending") return send(res, 200, false);
        row.review_status = "rejected";
        row.reviewed_at = new Date().toISOString();
        return send(res, 200, true);
      }

      return send(res, 404, { code: "PGRST202", message: `function ${fn} not found` });
    }

    // ── REST ────────────────────────────────────────────────────────────────
    if (p === "/rest/v1/profiles") {
      const id = url.searchParams.get("id") ?? "";
      if (id.includes(DONOR_ID)) return sendRows(req, res, [{ id: DONOR_ID, role: "member" }]);
      return sendRows(req, res, [{ id: ADMIN_ID, role: "admin" }]);
    }

    if (p === "/rest/v1/guest_listings") {
      if (req.method === "POST") {
        const row = {
          id: randomUUID(),
          ...body,
          delivery_code: String(100000 + Math.floor(Math.random() * 900000)),
          review_status: "pending",
          promoted_listing_id: null,
          reviewed_at: null,
          created_at: new Date().toISOString(),
        };
        state.guestRows.push(row);
        return sendRows(req, res, [row]);
      }
      let rows = state.guestRows;
      const code = url.searchParams.get("delivery_code");
      const status = url.searchParams.get("review_status");
      const id = url.searchParams.get("id");
      if (code?.startsWith("eq.")) rows = rows.filter((r) => r.delivery_code === code.slice(3));
      if (status?.startsWith("eq.")) rows = rows.filter((r) => r.review_status === status.slice(3));
      if (id?.startsWith("eq.")) rows = rows.filter((r) => r.id === id.slice(3));
      return sendRows(req, res, rows);
    }

    if (p === "/rest/v1/listings") {
      if (req.method === "POST") {
        const body2 = Array.isArray(body) ? body[0] : body;
        const created = { id: randomUUID(), ...body2, created_at: new Date().toISOString() };
        state.listings.push(created);
        return sendRows(req, res, [created]);
      }
      // PATCH — the take-down switch (/api/admin/listings) and approving a
      // quarantined listing (/api/admin/review) both write `needs_review`.
      if (req.method === "PATCH") {
        const id = (url.searchParams.get("id") ?? "").replace(/^eq\./, "");
        const idRows = state.listings.filter((l) => l.id === id);
        for (const row of idRows) Object.assign(row, Array.isArray(body) ? body[0] : body);
        return sendRows(req, res, idRows);
      }
      // Filter like PostgREST does: `needs_review` is how every caller separates
      // quarantined rows from live ones, so a stub that ignored it would report
      // listings in the review queue that are already published.
      let rows = state.listings;
      const needsReview = url.searchParams.get("needs_review");
      const id = url.searchParams.get("id");
      if (needsReview === "eq.true") rows = rows.filter((l) => l.needs_review === true);
      if (needsReview === "eq.false") rows = rows.filter((l) => l.needs_review !== true);
      if (id?.startsWith("eq.")) rows = rows.filter((l) => l.id === id.slice(3));
      return sendRows(req, res, rows);
    }

    return send(res, 200, []);
  });

  return new Promise((resolve) => {
    server.listen(port, () => resolve({ server, state, base }));
  });
}
