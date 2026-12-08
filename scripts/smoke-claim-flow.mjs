/**
 * End-to-end smoke test for the claim flow, points rule and PII boundary.
 *
 * Needs a running server (`npm run dev` or `npm start`) and a .env.local with
 * NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY. It creates three
 * throwaway users (smoke-donor / smoke-recipient / smoke-admin), runs the
 * happy path plus the abuse cases, then deletes everything it created.
 *
 *   node scripts/smoke-claim-flow.mjs
 *   SMOKE_BASE_URL=http://localhost:3111 node scripts/smoke-claim-flow.mjs
 */
import fs from "node:fs";

const BASE = process.env.SMOKE_BASE_URL ?? "http://localhost:3000";
const env = Object.fromEntries(
  fs.readFileSync(".env.local", "utf8").split(/\r?\n/).filter((l) => l && !l.startsWith("#")).map((l) => {
    const i = l.indexOf("=");
    return [l.slice(0, i), l.slice(i + 1)];
  })
);
const URL_ = env.NEXT_PUBLIC_SUPABASE_URL;
const SR = env.SUPABASE_SERVICE_ROLE_KEY;
const PW = "SmokeTest123!";
const log = (...a) => console.log(...a);
const fails = [];
function check(label, cond, extra = "") {
  log(`${cond ? "PASS" : "FAIL"}  ${label}${extra ? "  -> " + extra : ""}`);
  if (!cond) fails.push(label);
}

const srHeaders = { apikey: SR, Authorization: `Bearer ${SR}` };

async function ensureUser(email, name) {
  const r = await fetch(`${URL_}/auth/v1/admin/users`, {
    method: "POST",
    headers: { ...srHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: PW, email_confirm: true, user_metadata: { name } }),
  });
  if (r.ok) return (await r.json()).id;
  const list = await fetch(`${URL_}/auth/v1/admin/users?per_page=200`, { headers: srHeaders }).then((x) => x.json());
  const found = (list.users ?? []).find((u) => u.email === email);
  if (!found) throw new Error(`cannot create/find user ${email}: ${await r.text()}`);
  return found.id;
}

async function ensureProfile(id, name, role) {
  const existing = await fetch(`${URL_}/rest/v1/profiles?id=eq.${id}&select=id`, { headers: srHeaders }).then((r) => r.json());
  if (existing.length === 0) {
    await fetch(`${URL_}/rest/v1/profiles`, {
      method: "POST",
      headers: { ...srHeaders, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ id, name, phone: "+2348000000000", karma_points: 0, role }),
    });
  } else {
    await fetch(`${URL_}/rest/v1/profiles?id=eq.${id}`, {
      method: "PATCH",
      headers: { ...srHeaders, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ name, role }),
    });
  }
}

async function signin(email) {
  const r = await fetch(`${BASE}/api/auth/signin`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: PW }),
  });
  const body = await r.text();
  if (!r.ok) throw new Error(`signin failed ${r.status}: ${body}`);
  const jar = r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  return jar;
}

const call = (cookie, path, method = "GET", body) =>
  fetch(`${BASE}${path}`, {
    method,
    headers: { Cookie: cookie, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });

const karma = async (id) =>
  (await fetch(`${URL_}/rest/v1/profiles?id=eq.${id}&select=karma_points`, { headers: srHeaders }).then((r) => r.json()))[0]?.karma_points;

const listingPayload = (title) => ({
  donorName: "Smoke Donor",
  donorPhone: "+2348011112222",
  title,
  description: "smoke test",
  category: "Other",
  condition: "Good",
  location: "Lagos",
  photos: [`${URL_}/storage/v1/object/public/listings/smoke/test.jpg`],
  estimatedValue: 1000,
  valueCurrency: "NGN",
  selectionMethod: "fcfs",
});

const createdUsers = [];
let createdListings = [];
const createdGuestRows = [];
try {
  const donorId = await ensureUser("smoke-donor@reloved.test", "Smoke Donor");
  const recipientId = await ensureUser("smoke-recipient@reloved.test", "Smoke Recipient");
  const adminId = await ensureUser("smoke-admin@reloved.test", "Smoke Admin");
  const strangerId = await ensureUser("smoke-stranger@reloved.test", "Smoke Stranger");
  createdUsers.push(donorId, recipientId, adminId, strangerId);
  await ensureProfile(donorId, "Smoke Donor", "user");
  await ensureProfile(recipientId, "Smoke Recipient", "user");
  await ensureProfile(adminId, "Smoke Admin", "admin");
  await ensureProfile(strangerId, "Smoke Stranger", "user");
  // reset karma for a clean baseline
  await fetch(`${URL_}/rest/v1/profiles?id=eq.${donorId}`, {
    method: "PATCH",
    headers: { ...srHeaders, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ karma_points: 0 }),
  });

  const donorCookie = await signin("smoke-donor@reloved.test");
  const recipientCookie = await signin("smoke-recipient@reloved.test");
  const adminCookie = await signin("smoke-admin@reloved.test");
  const strangerCookie = await signin("smoke-stranger@reloved.test");
  log("signed in all four smoke users");

  // ---- 1. donor creates a listing ----
  const lr = await call(donorCookie, "/api/listings", "POST", listingPayload("Smoke claim flow item"));
  const listing = (await lr.json()).item;
  createdListings.push(listing.id);
  check("donor POST /api/listings -> 201", lr.status === 201, `status ${lr.status}`);
  check("owner response includes handover code", /^\d{6}$/.test(listing.deliveryCode ?? ""), listing.deliveryCode);

  const publicView = await fetch(`${BASE}/api/listings/${listing.id}`).then((r) => r.json());
  check("public detail hides code + contact", !("deliveryCode" in publicView.item) && !("donorPhone" in publicView.item));

  // Owner view: the donor must still be able to read their own code + contact number.
  const ownerView = await call(donorCookie, `/api/listings/${listing.id}`).then((r) => r.json());
  check("owner detail keeps code + contact", ownerView.item?.deliveryCode === listing.deliveryCode && ownerView.item?.donorPhone === "+2348011112222", `${ownerView.item?.deliveryCode} / ${ownerView.item?.donorPhone}`);

  const otherUserView = await call(recipientCookie, `/api/listings/${listing.id}`).then((r) => r.json());
  check("signed-in non-owner detail hides code + contact", !("deliveryCode" in (otherUserView.item ?? {})) && !("donorPhone" in (otherUserView.item ?? {})));

  // ---- 2. recipient claims (FCFS auto-lock) ----
  const cr = await call(recipientCookie, "/api/claims", "POST", { listingId: listing.id, deliveryMethod: "pickup" });
  const claimBody = await cr.json();
  const claim = claimBody.claim;
  check("recipient POST /api/claims -> 201 locked", cr.status === 201 && claim?.status === "locked", `status ${cr.status} ${claim?.status}`);
  check("claim response hides handover code", claimBody.listing && !("deliveryCode" in claimBody.listing));

  // ---- 2b. the claim list names the item ----
  // The dashboard only knows the caller's own listings, so the title has to come
  // from the claims endpoint; it used to render every claimed item as "Item".
  const recipientClaims = await call(recipientCookie, "/api/claims").then((r) => r.json());
  const listedClaim = (recipientClaims.claims ?? []).find((c) => c.id === claim.id);
  check("recipient claim list carries the listing title",
    listedClaim?.listingTitle === listing.title, listedClaim?.listingTitle ?? "(missing)");

  // ---- 3. confirm_receipt gating ----
  const noCode = await call(recipientCookie, `/api/claims/${claim.id}`, "PATCH", { action: "confirm_receipt" });
  check("confirm_receipt without code -> 400", noCode.status === 400, `status ${noCode.status}`);

  const wrong = await call(recipientCookie, `/api/claims/${claim.id}`, "PATCH", { action: "confirm_receipt", code: "000000" });
  check("confirm_receipt with wrong code -> 403", wrong.status === 403, `status ${wrong.status}`);
  check("no point awarded after wrong code", (await karma(donorId)) === 0, String(await karma(donorId)));

  // A stranger cannot close someone else's handover. (The donor's own attempt is
  // checked in 3b against a listing of its own, so the absolute karma checks
  // here stay on a clean baseline.)
  const stranger = await call(strangerCookie, `/api/claims/${claim.id}`, "PATCH", { action: "confirm_receipt", code: listing.deliveryCode });
  check("an unrelated user cannot confirm someone else's handover -> 403/404",
    [403, 404].includes(stranger.status), `status ${stranger.status}`);

  const right = await call(recipientCookie, `/api/claims/${claim.id}`, "PATCH", { action: "confirm_receipt", code: listing.deliveryCode });
  const rightBody = await right.json();
  check("confirm_receipt with right code -> 200 delivered", right.status === 200 && rightBody.claim?.status === "delivered", `status ${right.status} ${rightBody.claim?.status}`);
  check("donor awarded exactly 1 point", (await karma(donorId)) === 1, String(await karma(donorId)));

  const again = await call(recipientCookie, `/api/claims/${claim.id}`, "PATCH", { action: "confirm_receipt", code: listing.deliveryCode });
  check("double confirm_receipt does not award again", again.status === 200 && (await karma(donorId)) === 1, `status ${again.status} karma ${await karma(donorId)}`);

  // ---- 3b. nobody but the recipient or an admin can close a handover ----
  const lrDoor = await call(donorCookie, "/api/listings", "POST", listingPayload("Smoke donor-confirm item"));
  const listingDoor = (await lrDoor.json()).item;
  createdListings.push(listingDoor.id);
  const crDoor = await call(recipientCookie, "/api/claims", "POST", { listingId: listingDoor.id, deliveryMethod: "pickup" });
  const claimDoor = (await crDoor.json()).claim;
  const karmaBeforeDoor = await karma(donorId);

  // A donor confirming their own handover proves nothing: they own the item,
  // they own the code, and they are the one who stands to gain the point.
  const donorTried = await call(donorCookie, `/api/claims/${claimDoor.id}`, "PATCH", { action: "confirm_receipt" });
  check("donor cannot confirm their own handover -> 403", donorTried.status === 403, `status ${donorTried.status}`);
  check("donor attempt awards no point", (await karma(donorId)) === karmaBeforeDoor, `${karmaBeforeDoor} -> ${await karma(donorId)}`);

  // ...and the admin is the escape hatch when a recipient goes quiet: phone the
  // donor, then close it from the ops console.
  const adminClose = await call(adminCookie, `/api/admin/claims/${claimDoor.id}`, "PATCH", { markDelivered: true });
  check("admin can still close the handover -> 200", adminClose.status === 200, `status ${adminClose.status}`);
  check("admin-closed handover credits exactly 1 point", (await karma(donorId)) === karmaBeforeDoor + 1,
    `${karmaBeforeDoor} -> ${await karma(donorId)}`);

  // ---- 3c. guest listings are not exempt from the code gate ----
  // A guest donation has no donor account, so `listings.delivery_code` is null
  // by design (20250112000000_guest_listing_quarantine.sql) and the guest's code
  // lives in `guest_listings`. The admin is the party who can read it out, which
  // is the whole point of not exempting anyone.
  const GUEST_CODE = "424242";
  const guestRowRes = await fetch(`${URL_}/rest/v1/guest_listings`, {
    method: "POST",
    headers: { ...srHeaders, "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({
      donor_name: "Smoke Guest",
      donor_phone: "+2348099998888",
      title: "Smoke guest-code item",
      category: "Other",
      condition: "Good",
      location: "Lagos",
      delivery_code: GUEST_CODE,
      review_status: "promoted",
    }),
  });
  const guestRow = (await guestRowRes.json())[0];
  if (!guestRow?.id) {
    check("guest_listings quarantine table is reachable", false, `status ${guestRowRes.status}`);
  } else {
    createdGuestRows.push(guestRow.id);

    const lrGuest = await call(donorCookie, "/api/listings", "POST", listingPayload("Smoke guest-code item"));
    const listingGuest = (await lrGuest.json()).item;
    createdListings.push(listingGuest.id);
    // Reshape the listing into what a promoted guest submission looks like: no
    // donor account, no code on the listing, only the quarantine row behind it.
    await fetch(`${URL_}/rest/v1/listings?id=eq.${listingGuest.id}`, {
      method: "PATCH",
      headers: { ...srHeaders, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ donor_id: null, delivery_code: null, guest_listing_id: guestRow.id }),
    });
    const crGuest = await call(recipientCookie, "/api/claims", "POST", { listingId: listingGuest.id, deliveryMethod: "pickup" });
    const claimGuest = (await crGuest.json()).claim;
    const karmaBeforeGuest = await karma(donorId);

    const guestNoCode = await call(recipientCookie, `/api/claims/${claimGuest.id}`, "PATCH", { action: "confirm_receipt" });
    check("guest listing: confirm without code -> 400", guestNoCode.status === 400, `status ${guestNoCode.status}`);
    const guestWrong = await call(recipientCookie, `/api/claims/${claimGuest.id}`, "PATCH", { action: "confirm_receipt", code: "000000" });
    check("guest listing: wrong code -> 403", guestWrong.status === 403, `status ${guestWrong.status}`);

    // The admin console is the hand-out point for the code.
    const adminClaims = await call(adminCookie, "/api/admin/claims").then((r) => r.json());
    const adminRow = (adminClaims.claims ?? []).find((x) => x.id === claimGuest.id);
    check("admin console exposes the guest handover code", adminRow?.handoverCode === GUEST_CODE, adminRow?.handoverCode);

    const guestRight = await call(recipientCookie, `/api/claims/${claimGuest.id}`, "PATCH", { action: "confirm_receipt", code: GUEST_CODE });
    check("guest listing: right code closes the handover -> 200 delivered",
      guestRight.status === 200 && (await guestRight.json()).claim?.status === "delivered", `status ${guestRight.status}`);
    check("guest handover credits nobody", (await karma(donorId)) === karmaBeforeGuest,
      `${karmaBeforeGuest} -> ${await karma(donorId)}`);

    // ---- 3d. no code anywhere is refused, not waved through ----
    const lrNoCode = await call(donorCookie, "/api/listings", "POST", listingPayload("Smoke no-code item"));
    const listingNoCode = (await lrNoCode.json()).item;
    createdListings.push(listingNoCode.id);
    await fetch(`${URL_}/rest/v1/listings?id=eq.${listingNoCode.id}`, {
      method: "PATCH",
      headers: { ...srHeaders, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify({ donor_id: null, delivery_code: null }),
    });
    const crNoCode = await call(recipientCookie, "/api/claims", "POST", { listingId: listingNoCode.id, deliveryMethod: "pickup" });
    const claimNoCode = (await crNoCode.json()).claim;
    const orphan = await call(recipientCookie, `/api/claims/${claimNoCode.id}`, "PATCH", {
      action: "confirm_receipt",
      code: "123456",
    });
    check("no code on file -> 403 (admin must close)", orphan.status === 403, `status ${orphan.status}`);
    const adminOrphan = await call(adminCookie, `/api/admin/claims/${claimNoCode.id}`, "PATCH", { markDelivered: true });
    check("admin can still close a code-less handover -> 200", adminOrphan.status === 200, `status ${adminOrphan.status}`);

    // ---- 3e. a closed journey cannot be deleted ----
    // 20250114000000_protect_completed_handovers.sql puts the refusal in the
    // database, because nothing in the app deletes anything: deletions arrive
    // through the SQL editor, a service-role script, or a cascade. Probing with
    // a nil id first, so a database that predates the migration reports a SKIP
    // instead of three mystery failures.
    const guard = await fetch(`${URL_}/rest/v1/rpc/purge_listing`, {
      method: "POST",
      headers: { ...srHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({ p_listing_id: "00000000-0000-0000-0000-000000000000" }),
    });
    if (!guard.ok) {
      log(`SKIP  closed-journey delete guards  -> purge_listing() ${guard.status}; apply supabase/migrations/20250114000000_protect_completed_handovers.sql`);
    } else {
      const delListing = await fetch(`${URL_}/rest/v1/listings?id=eq.${listingGuest.id}`, { method: "DELETE", headers: srHeaders });
      check("delivered listing cannot be deleted (DB guard)", !delListing.ok, `status ${delListing.status}`);
      const delClaim = await fetch(`${URL_}/rest/v1/claims?id=eq.${claimGuest.id}`, { method: "DELETE", headers: srHeaders });
      check("delivered claim cannot be deleted (DB guard)", !delClaim.ok, `status ${delClaim.status}`);
      const delGuest = await fetch(`${URL_}/rest/v1/guest_listings?id=eq.${guestRow.id}`, { method: "DELETE", headers: srHeaders });
      check("guest submission behind a live listing cannot be deleted", !delGuest.ok, `status ${delGuest.status}`);

      const purged = await fetch(`${URL_}/rest/v1/rpc/purge_listing`, {
        method: "POST",
        headers: { ...srHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ p_listing_id: listingGuest.id }),
      });
      check("purge_listing() is the deliberate exit -> 200", purged.ok, `status ${purged.status}`);
      const stillThere = await fetch(`${URL_}/rest/v1/listings?id=eq.${listingGuest.id}&select=id`, { headers: srHeaders }).then((r) => r.json());
      check("purged listing is really gone", stillThere.length === 0, JSON.stringify(stillThere));
    }

    // ---- 3f. deleting a person keeps their items, and leaves a trail ----
    // 20250115000000_keep_items_when_account_is_deleted.sql: the listing is the
    // record of the item, the account is just a login. Deleting the account must
    // unlink it, not take it, and must record the deletion. Probing the audit
    // table first, so a database that predates the migration reports a SKIP
    // rather than three failures about a cascade that is still in place.
    const probe = await fetch(`${URL_}/rest/v1/account_deletions?select=id&limit=1`, { headers: srHeaders });
    if (!probe.ok) {
      log(`SKIP  account deletion keeps the item  -> account_deletions ${probe.status}; apply supabase/migrations/20250115000000_keep_items_when_account_is_deleted.sql`);
    } else {
      const gone = await ensureUser("smoke-gone@reloved.test", "Smoke Gone");
      createdUsers.push(gone);
      await ensureProfile(gone, "Smoke Gone", "user");
      const lrGone = await call(donorCookie, "/api/listings", "POST", listingPayload("Smoke orphaned item"));
      const listingGone = (await lrGone.json()).item;
      createdListings.push(listingGone.id);
      await fetch(`${URL_}/rest/v1/listings?id=eq.${listingGone.id}`, {
        method: "PATCH",
        headers: { ...srHeaders, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ donor_id: gone, donor_name: "Smoke Gone" }),
      });
      const delUser = await fetch(`${URL_}/auth/v1/admin/users/${gone}`, { method: "DELETE", headers: srHeaders });
      check("an account can be deleted", delUser.ok, `status ${delUser.status}`);
      const keptListing = await fetch(`${URL_}/rest/v1/listings?id=eq.${listingGone.id}&select=id,donor_id`, { headers: srHeaders }).then((r) => r.json());
      check("its listing survives the account deletion", keptListing.length === 1, JSON.stringify(keptListing));
      check("and is unlinked, not deleted", keptListing[0]?.donor_id === null, `donor_id=${keptListing[0]?.donor_id}`);
      const trail = await fetch(`${URL_}/rest/v1/account_deletions?deleted_user_id=eq.${gone}`, { headers: srHeaders }).then((r) => r.json());
      check("the deletion is audited", trail.length === 1, `${trail.length} rows`);
      check("the audit row names the kept listing", (trail[0]?.listing_ids ?? []).includes(listingGone.id), JSON.stringify(trail[0]?.listing_ids));
      await fetch(`${URL_}/rest/v1/account_deletions?deleted_user_id=eq.${gone}`, { method: "DELETE", headers: srHeaders });
    }
  }

  // ---- 4. dispatch is admin-only and awards nothing ----
  const donorDispatch = await call(donorCookie, `/api/claims/${claim.id}`, "PATCH", { action: "dispatch" });
  check("user dispatch on claims route -> 403", donorDispatch.status === 403, `status ${donorDispatch.status}`);

  const lr2 = await call(donorCookie, "/api/listings", "POST", listingPayload("Smoke dispatch item"));
  const listing2 = (await lr2.json()).item;
  createdListings.push(listing2.id);
  const cr2 = await call(recipientCookie, "/api/claims", "POST", { listingId: listing2.id, deliveryMethod: "pickup" });
  const claim2 = (await cr2.json()).claim;
  check("second claim created locked", cr2.status === 201 && claim2?.status === "locked", `status ${cr2.status}`);

  const karmaBefore = await karma(donorId);
  const disp = await call(adminCookie, `/api/admin/dispatch/${claim2.id}`, "POST");
  check("admin dispatch -> 200", disp.status === 200, `status ${disp.status}`);
  check("admin dispatch awards no point", (await karma(donorId)) === karmaBefore, `${karmaBefore} -> ${await karma(donorId)}`);
} catch (e) {
  fails.push("exception: " + e.message);
  log("ERROR", e);
} finally {
  // Teardown goes through the purge helper: a delivered claim and the listing
  // it closed can no longer be deleted row by row (see
  // 20250114000000_protect_completed_handovers.sql). On a database that
  // predates that migration the RPC is missing, and the plain deletes below
  // are what the script used to do.
  const purgeListing = async (id) => {
    const rpc = await fetch(`${URL_}/rest/v1/rpc/purge_listing`, {
      method: "POST",
      headers: { ...srHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({ p_listing_id: id }),
    });
    if (rpc.ok) return;
    await fetch(`${URL_}/rest/v1/claims?listing_id=eq.${id}`, { method: "DELETE", headers: srHeaders });
    await fetch(`${URL_}/rest/v1/listings?id=eq.${id}`, { method: "DELETE", headers: srHeaders });
  };
  for (const id of createdListings) {
    await purgeListing(id);
  }
  for (const id of createdGuestRows) {
    await fetch(`${URL_}/rest/v1/guest_listings?id=eq.${id}`, { method: "DELETE", headers: srHeaders });
  }
  for (const id of createdUsers) {
    await fetch(`${URL_}/auth/v1/admin/users/${id}`, { method: "DELETE", headers: srHeaders });
  }
  // Deleting an account writes an audit row (20250115000000). The fixtures are
  // not real people, so their trail goes with them.
  for (const id of createdUsers) {
    await fetch(`${URL_}/rest/v1/account_deletions?deleted_user_id=eq.${id}`, { method: "DELETE", headers: srHeaders });
  }
  log("cleanup done");
  log(fails.length === 0 ? "\nALL CHECKS PASSED" : `\n${fails.length} FAILED: ${fails.join(" | ")}`);
}
