// Guest-quarantine contract check.
//
//   node scripts/guest-quarantine-check.mjs
//
// Boots scripts/fake-supabase.mjs, starts `npm run dev` against it on a spare
// port and drives the real route handlers over HTTP. No database, no Supabase
// project, no migrations required — it asserts what the API *promises*:
//
//   * a guest upload returns a staged ref (`guest-uploads/...`), never a URL
//   * a guest listing is written to guest_listings with a 6-digit code
//   * photos cannot be smuggled across the guest/donor boundary
//   * the review queue serves short-lived signed URLs for staged photos
//   * approve copies the objects, promotes, then deletes the staged originals
//   * an unreadable photo aborts the approval (502) instead of publishing
//   * reject keeps the submission as an audit row and deletes its photos
//   * the guest can look the code up and see the outcome, with no PII
//
// It does not prove the SQL in 20250112000000 behaves the same way — only a real
// database can — so run the anon-key probes in the README after applying it.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { startStub, ADMIN_ID, ADMIN_TOKEN, DONOR_ID, DONOR_TOKEN } from "./fake-supabase.mjs";

const STUB_PORT = 4599;
const PORT = 3117;
const APP = `http://localhost:${PORT}`;
const repo = fileURLToPath(new URL("..", import.meta.url));
const results = [];

function check(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  — ${detail}` : ""}`);
}

const session = {
  access_token: ADMIN_TOKEN,
  refresh_token: "stub-refresh",
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  expires_in: 3600,
  token_type: "bearer",
  user: {
    id: ADMIN_ID, aud: "authenticated", role: "authenticated",
    email: "admin@reloved.test", user_metadata: { name: "Admin" },
  },
};
const cookieValue = "base64-" + Buffer.from(JSON.stringify(session)).toString("base64");
const adminCookie = `sb-localhost-auth-token=${cookieValue}`;

const stub = await startStub(STUB_PORT);
const log = fs.openSync(`${os.tmpdir()}/reloved-guest-check-dev.log`, "w");
const dev = spawn("npm", ["run", "dev"], {
  cwd: repo,
  env: {
    ...process.env,
    PORT: String(PORT),
    NEXT_PUBLIC_SUPABASE_URL: `http://localhost:${STUB_PORT}`,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "stub-anon",
    SUPABASE_ANON_KEY: "stub-anon",
    SUPABASE_SERVICE_ROLE_KEY: "stub-service",
    TURNSTILE_SECRET_KEY: "",
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: "",
  },
  stdio: ["ignore", log, log],
});

function shutdown(code) {
  try { dev.kill("SIGTERM"); } catch {}
  try { stub.server.close(); } catch {}
  setTimeout(() => process.exit(code), 300);
}

async function waitForServer() {
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${APP}/api/health`);
      if (res.ok) return true;
    } catch {}
    await new Promise((r) => setTimeout(r, 1500));
  }
  return false;
}

const json = async (res) => {
  try { return await res.json(); } catch { return {}; }
};

async function run() {
  if (!(await waitForServer())) {
    const devLog = `${os.tmpdir()}/reloved-guest-check-dev.log`;
    console.log(`server never came up — see ${devLog}`);
    // `next dev` refuses to boot a second server for the same project (Next 16
    // writes .next/dev/lock), so a running `npm run dev` is the usual culprit.
    const tail = fs.existsSync(devLog) ? fs.readFileSync(devLog, "utf8") : "";
    if (/Another next dev server is already running/.test(tail)) {
      const pid = tail.match(/PID:\s+(\d+)/)?.[1];
      console.log(
        `\nA dev server for this project is already running${pid ? ` (PID ${pid})` : ""}. ` +
          "This check needs its own server because it points the app at a stub Supabase, " +
          `so stop it first (kill ${pid ?? "<pid>"}) and re-run.`
      );
    }
    return shutdown(1);
  }

  // ── 1. Guest photo upload lands in the PRIVATE staging bucket ─────────────
  const fd = new FormData();
  fd.append("files", new Blob([Buffer.from("png-bytes")], { type: "image/png" }), "photo.png");
  const upRes = await fetch(`${APP}/api/listings/upload`, { method: "POST", body: fd });
  const up = await json(upRes);
  const ref = up.urls?.[0] ?? "";
  check("guest upload → 200", upRes.status === 200, `HTTP ${upRes.status}`);
  check("guest upload returns a staged ref, not a URL", ref.startsWith("guest-uploads/guest/") && !ref.startsWith("http"), ref);
  check("guest upload flags staged:true", up.staged === true, JSON.stringify(up.staged));

  // ── 2. Guest listing POST → quarantine row, code in the response ──────────
  const payload = {
    donorName: "Harness Guest", donorPhone: "+2348123456789", title: "Harness sofa",
    description: "", category: "Furniture", condition: "Good", location: "Lekki",
    photos: [ref], estimatedValue: 5000, valueCurrency: "NGN", selectionMethod: "fcfs",
  };
  const postRes = await fetch(`${APP}/api/listings`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload),
  });
  const posted = await json(postRes);
  const code = posted.item?.deliveryCode ?? "";
  check("guest listing POST → 201", postRes.status === 201, `HTTP ${postRes.status} ${posted.error ?? ""}`);
  check("guest listing keeps a 6-digit code for the guest", /^\d{6}$/.test(code), code);
  check("guest listing response has no public URL photos", !JSON.stringify(posted).includes("object/public"), "");

  // ── 3. A guest cannot smuggle a public URL through photos ────────────────
  const smuggle = await fetch(`${APP}/api/listings`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...payload, photos: [`http://localhost:${STUB_PORT}/storage/v1/object/public/listings/x.jpg`] }),
  });
  const smuggleBody = await json(smuggle);
  check("guest POST with a public photo URL → 400", smuggle.status === 400, `HTTP ${smuggle.status} ${smuggleBody.error ?? ""}`);

  // ── 4. The guest can come back with the code ─────────────────────────────
  const look = await fetch(`${APP}/api/guest/submission?code=${code}`);
  const looked = await json(look);
  check("guest lookup → 200 pending", look.status === 200 && looked.submission?.status === "pending", `HTTP ${look.status} ${looked.error ?? ""}`);
  check("guest lookup returns no PII", !JSON.stringify(looked).includes("2348123456789"), "");
  const lookBad = await fetch(`${APP}/api/guest/submission?code=000000`);
  check("guest lookup unknown code → 404", lookBad.status === 404, `HTTP ${lookBad.status}`);
  const lookShort = await fetch(`${APP}/api/guest/submission?code=12`);
  check("guest lookup malformed code → 400", lookShort.status === 400, `HTTP ${lookShort.status}`);

  // ── 4b. Signed-in donor flow unchanged: public bucket, public URLs ───────
  const donorSession = {
    ...session,
    access_token: DONOR_TOKEN,
    user: { id: DONOR_ID, aud: "authenticated", role: "authenticated", email: "donor@reloved.test", user_metadata: { name: "Donor" } },
  };
  const donorCookie = `sb-localhost-auth-token=base64-${Buffer.from(JSON.stringify(donorSession)).toString("base64")}`;

  const dfd = new FormData();
  dfd.append("files", new Blob([Buffer.from("png-bytes")], { type: "image/png" }), "donor.png");
  const donorUpRes = await fetch(`${APP}/api/listings/upload`, { method: "POST", body: dfd, headers: { cookie: donorCookie } });
  const donorUp = await json(donorUpRes);
  const donorUrl = donorUp.urls?.[0] ?? "";
  check("signed-in upload still lands in the public bucket",
    donorUpRes.status === 200 && donorUrl.startsWith(`http://localhost:${STUB_PORT}/storage/v1/object/public/listings/${DONOR_ID}/`),
    donorUrl);
  check("signed-in upload is not flagged as staged", donorUp.staged === false, String(donorUp.staged));

  const donorPostRes = await fetch(`${APP}/api/listings`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: donorCookie },
    body: JSON.stringify({ ...payload, donorName: "Donor", donorPhone: "+2348999999999", photos: [donorUrl], selectionMethod: "manual" }),
  });
  const donorPost = await json(donorPostRes);
  check("signed-in donor can still list with a public photo URL",
    donorPostRes.status === 201 && /^\d{6}$/.test(donorPost.item?.deliveryCode ?? ""),
    `HTTP ${donorPostRes.status} ${donorPost.error ?? ""}`);

  const donorStaged = await fetch(`${APP}/api/listings`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: donorCookie },
    body: JSON.stringify({ ...payload, donorName: "Donor", photos: ["guest-uploads/guest/x.jpg"] }),
  });
  check("signed-in donor cannot submit a staged guest ref", donorStaged.status === 400, `HTTP ${donorStaged.status}`);

  // ── 5. Admin review requires an admin session ────────────────────────────
  const anonReview = await fetch(`${APP}/api/admin/review`);
  check("review queue without a session → 401", anonReview.status === 401, `HTTP ${anonReview.status}`);

  const adminGet = (path) => fetch(`${APP}${path}`, { headers: { cookie: adminCookie } });
  const patch = (body) => fetch(`${APP}/api/admin/review`, {
    method: "PATCH",
    headers: { "content-type": "application/json", cookie: adminCookie },
    body: JSON.stringify(body),
  });

  const reviewRes = await adminGet("/api/admin/review");
  const review = await json(reviewRes);
  const rows = review.listings ?? [];
  check("review queue with an admin session → 200", reviewRes.status === 200, `HTTP ${reviewRes.status} ${review.error ?? ""}`);
  check("review queue is sourced from guest_listings (pending only)",
    rows.length === 4 && rows.every((r) => /^\d{6}$/.test(r.deliveryCode ?? "")) && !rows.some((r) => r.title.startsWith("Already")),
    `${rows.length} rows: ${rows.map((r) => r.title).join(", ")}`);
  const firstPhotos = rows[0]?.photos ?? [];
  check("review photos are short-lived signed URLs, never public",
    firstPhotos.length === 2 && firstPhotos.every((u) => u.includes("/object/sign/guest-uploads/")),
    JSON.stringify(firstPhotos.slice(0, 1)));
  check("review queue carries the guest code for admin coordination",
    /^\d{6}$/.test(rows[0]?.deliveryCode ?? ""), rows[0]?.deliveryCode);
  check("every queue row says where it came from",
    rows.every((r) => r.source === "guest"), rows.map((r) => r.source).join(","));

  // ── 5b. A listing quarantined in place is in the queue too ───────────────
  // A guest submission made against an older deployment lands in `listings`
  // with needs_review = true. Reading only guest_listings left such a row
  // invisible to every admin screen; the queue must show it, and approving it
  // must clear the flag rather than creating a second listing.
  const flagged = {
    id: "cccccccc-0000-0000-0000-00000000000f",
    donor_name: "Legacy Guest", donor_phone: "+2348111222333", donor_email: null,
    title: "Quarantined sideboard", category: "Furniture", condition: "Good",
    location: "Lagos", photos: [`http://localhost:${STUB_PORT}/storage/v1/object/public/listings/guest/legacy.jpg`],
    delivery_code: "778899", estimated_value: 2500, value_currency: "NGN",
    selection_method: "fcfs", status: "available", needs_review: true,
    guest_listing_id: null, created_at: new Date().toISOString(),
  };
  stub.state.listings.push(flagged);

  const withFlagged = await json(await adminGet("/api/admin/review"));
  const flaggedRow = (withFlagged.listings ?? []).find((r) => r.id === flagged.id);
  check("a quarantined listing appears in the review queue", Boolean(flaggedRow),
    `${(withFlagged.listings ?? []).length} rows`);
  check("it is labelled as a listing, with its contact details",
    flaggedRow?.source === "listing" && flaggedRow?.donorPhone === "+2348111222333" && flaggedRow?.deliveryCode === "778899",
    `${flaggedRow?.source} ${flaggedRow?.donorPhone}`);

  const approveFlagged = await json(await patch({ id: flagged.id, action: "approve" }));
  check("approving it clears needs_review instead of promoting",
    approveFlagged.ok === true && flagged.needs_review === false,
    `ok=${approveFlagged.ok} needs_review=${flagged.needs_review}`);
  check("no second listing was created for it",
    stub.state.listings.filter((l) => l.title === "Quarantined sideboard").length === 1);
  // Drop the fixture again so the later assertions see the original queue.
  stub.state.listings.splice(stub.state.listings.indexOf(flagged), 1);

  // ── 6. Approve: copy photos → promote → delete staged originals ──────────
  const g1 = rows[0];
  stub.state.storageOps.length = 0;
  stub.state.rpcCalls.length = 0;
  const approveRes = await patch({ id: g1.id, action: "approve" });
  const approved = await json(approveRes);
  check("approve → 200", approveRes.status === 200 && approved.ok === true, `HTTP ${approveRes.status} ${approved.error ?? ""}`);

  const promoted = stub.state.listings.find((l) => l.id === approved.listingId);
  check("approve created the public listing", Boolean(promoted), approved.listingId);
  check("public listing photos are public URLs after the copy",
    (promoted?.photos ?? []).length === 2 && promoted.photos.every((u) => u.includes("/object/public/listings/guest/")),
    JSON.stringify(promoted?.photos ?? []));
  check("public listing carries no donor PII",
    promoted?.donor_phone === null && promoted?.donor_email === null && promoted?.delivery_code === null, "");

  const promoteCall = stub.state.rpcCalls.find((c) => c.fn === "promote_guest_listing");
  check("promote RPC received the copied photo URLs",
    Array.isArray(promoteCall?.args?.p_photos) && promoteCall.args.p_photos.every((u) => u.includes("/object/public/")),
    JSON.stringify(promoteCall?.args?.p_photos ?? null));
  check("promote RPC received the reviewing admin id", promoteCall?.args?.p_admin_id === ADMIN_ID, promoteCall?.args?.p_admin_id);

  const uploads = stub.state.storageOps.filter((o) => o.op === "upload");
  check("staged objects were copied into the public bucket",
    uploads.length === 2 && uploads.every((o) => o.bucket === "listings"), JSON.stringify(uploads.map((o) => o.bucket)));
  const cleanup = stub.state.storageOps.filter((o) => o.op === "delete" && o.bucket === "guest-uploads");
  check("staged originals were deleted after approval", cleanup.length === 1 && cleanup[0].paths.length === 2, JSON.stringify(cleanup[0]?.paths ?? []));

  // ── 7. A photo that cannot be copied must not publish anything ───────────
  const g2 = rows.find((r) => r.title === "Broken photo item");
  stub.state.storageOps.length = 0;
  stub.state.rpcCalls.length = 0;
  const brokenRes = await patch({ id: g2.id, action: "approve" });
  const broken = await json(brokenRes);
  check("approve with an unreadable photo → 502", brokenRes.status === 502, `HTTP ${brokenRes.status} ${broken.error ?? ""}`);
  check("nothing is promoted when the photo copy fails", stub.state.rpcCalls.length === 0, `${stub.state.rpcCalls.length} RPC calls`);
  check("the submission stays pending for a retry",
    stub.state.guestRows.find((r) => r.id === g2.id)?.review_status === "pending", "");

  // ── 8. Reject: submission kept as an audit row, photos deleted ───────────
  const g3 = rows.find((r) => r.title === "Rejectable item");
  stub.state.storageOps.length = 0;
  const rejectRes = await patch({ id: g3.id, action: "remove" });
  const rejected = await json(rejectRes);
  check("reject → 200", rejectRes.status === 200 && rejected.ok === true, `HTTP ${rejectRes.status} ${rejected.error ?? ""}`);
  const keptRow = stub.state.guestRows.find((r) => r.id === g3.id);
  check("rejected submission is kept (audit trail), not deleted",
    keptRow?.review_status === "rejected" && keptRow.delivery_code === "333333", keptRow?.review_status);
  const rejectedDeletes = stub.state.storageOps.filter((o) => o.op === "delete" && o.bucket === "guest-uploads");
  check("reject deletes the staged photos", rejectedDeletes.length === 1 && rejectedDeletes[0].paths.length === 1, JSON.stringify(rejectedDeletes[0]?.paths ?? []));

  // ── 8b. A submission whose photos are already public URLs ────────────────
  // Possible window: the quarantine migration is applied but the new deploy is
  // not, so guest rows hold public-bucket URLs. Approving one must keep those
  // URLs AND must not delete the objects it just published.
  const legacyUrl = `http://localhost:${STUB_PORT}/storage/v1/object/public/listings/legacy/x.jpg`;
  const legacyId = "aaaaaaaa-0000-0000-0000-000000000006";
  stub.state.guestRows.push({
    ...stub.state.guestRows[0],
    id: legacyId,
    title: "Legacy public photos",
    photos: [legacyUrl],
    delivery_code: "666666",
    review_status: "pending",
    promoted_listing_id: null,
  });
  stub.state.storageOps.length = 0;
  const legacyRes = await patch({ id: legacyId, action: "approve" });
  const legacyBody = await json(legacyRes);
  const legacyListing = stub.state.listings.find((l) => l.id === legacyBody.listingId);
  check("approve keeps already-public photos untouched",
    legacyRes.status === 200 && legacyListing?.photos?.[0] === legacyUrl,
    JSON.stringify(legacyListing?.photos ?? []));
  check("approve never deletes photos it just published",
    !stub.state.storageOps.some((o) => o.op === "delete"),
    JSON.stringify(stub.state.storageOps.filter((o) => o.op === "delete")));

  // ── 9. Idempotency + guarding already-decided rows ──────────────────────
  const againRes = await patch({ id: g1.id, action: "approve" });
  const again = await json(againRes);
  check("approving twice returns the same listing (idempotent)",
    againRes.status === 200 && again.listingId === approved.listingId, `HTTP ${againRes.status}`);

  const rejectedApprove = await patch({ id: "aaaaaaaa-0000-0000-0000-000000000005", action: "approve" });
  check("approving a rejected submission → 409", rejectedApprove.status === 409, `HTTP ${rejectedApprove.status}`);

  const rejectAgain = await patch({ id: g3.id, action: "remove" });
  check("rejecting twice → 404", rejectAgain.status === 404, `HTTP ${rejectAgain.status}`);

  const missing = await patch({ id: "aaaaaaaa-0000-0000-0000-000000000099", action: "approve" });
  check("unknown submission → 404", missing.status === 404, `HTTP ${missing.status}`);

  // ── 10. Guest lookup reflects the outcome ───────────────────────────────
  const liveLook = await fetch(`${APP}/api/guest/submission?code=${keptRow.delivery_code}`);
  const liveBody = await json(liveLook);
  check("guest lookup shows a rejected submission as rejected",
    liveLook.status === 200 && liveBody.submission?.status === "rejected", JSON.stringify(liveBody.submission?.status));

  const promotedLook = await fetch(`${APP}/api/guest/submission?code=444444`);
  const promotedBody = await json(promotedLook);
  check("guest lookup shows a promoted submission as live with its listing id",
    promotedBody.submission?.status === "live" && promotedBody.submission?.listingId === "bbbbbbbb-0000-0000-0000-000000000004",
    JSON.stringify(promotedBody.submission ?? null));

  // ── summary ─────────────────────────────────────────────────────────────
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  shutdown(failed.length === 0 ? 0 : 1);
}

run().catch((err) => {
  console.error("harness crashed:", err);
  shutdown(1);
});
