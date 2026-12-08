# Reloved

**Give what you don't need. Relove what you find.**

Reloved is a donor-to-recipient rehoming platform. Donors list pre-loved items for free — **no account needed**: a guest just leaves a name and a phone number. Recipients claim what they need and either collect it at a Safe Spot or cover the courier fee, an admin coordinates the handover, and when the **recipient confirms they physically received the item** the donor earns **+1 Reloved Point** (registered donors only) and the recipient can post a thank-you story to the **Impact Wall**.

Built with **Next.js 16 (App Router) + TypeScript + Tailwind CSS 4 + Supabase** (Auth, Postgres, Storage). The UI never touches the database directly: every read and write goes through a REST API in `src/app/api/**`, consumed by a typed client (`src/lib/api.ts`).

---

## Table of contents

- [How it works (5 steps)](#how-it-works-5-steps)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Project structure](#project-structure)
- [SEO, link previews & GEO](#seo-link-previews--geo)
- [API reference](#api-reference)
- [Privacy: who can see what](#privacy-who-can-see-what)
- [Guest listings](#guest-listings)
- [Data model](#data-model)
- [Domain rules](#domain-rules)
- [Scripts](#scripts)
- [Roadmap](#roadmap)

---

## How it works (5 steps)

```
 Donor                       Reloved API                     Recipient / Admin
 -----                       -----------                     -----------------
 1. List item -------------> POST /api/listings   (account optional — guests leave a phone)
                              no account => Turnstile + per-IP throttle
                              guest listing => held for admin review
 2. Sign up (optional) -----> POST /api/auth/signup -> /verify (email OTP)
                              (choose FCFS or manual pick)
                                                             3. "I Want This" -> POST /api/claims
                                                                FCFS => locked immediately
                                                                manual => open to more claims
                                                                (donor picks one -> choose)
                                                                courier => pay fee (PATCH pay)
                                                             4. Admin queue -> POST /api/admin/dispatch/:claimId
                                                                courier delivers
                                                             5. Whoever confirms first -> claim + item delivered
                                                                recipient: PATCH confirm_receipt + code
                                                                donor: PATCH confirm_receipt (no code)
                                                                admin: PATCH /api/admin/claims/:id {markDelivered}
                                                                donor +1 point, story on /impact
```

**Points are awarded by the server, when a handover is confirmed.** A client cannot grant points: the point lands on the first confirmation of delivery — by the recipient (with the handover code) or by an admin marking the claim delivered — and never a second time. The donor cannot confirm their own handover, and dispatching alone awards nothing — see [Domain rules](#domain-rules).

---

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router) |
| Language | TypeScript 5 (strict) |
| Styling | Tailwind CSS 4 + hand-rolled `card` / `input` / `btn-*` / `badge` utilities in `src/components/ui.tsx` |
| Validation | Zod on every write route |
| API | REST route handlers under `src/app/api/**` |
| Auth | Supabase Auth, session in an HttpOnly cookie via `@supabase/ssr` |
| Database | Supabase Postgres with row-level security (`supabase/migrations`) |
| File storage | Supabase Storage: public `listings` bucket for approved photos, private `guest-uploads` bucket for guest photos awaiting review (max 5 photos, 3 MB each) |
| Bot protection | Cloudflare Turnstile on guest (no-account) listing submissions |
| Icons | lucide-react |

---

## Getting started

### Prerequisites

- Node.js 20+
- npm 10+
- A Supabase project (free tier is fine)
- A Cloudflare Turnstile site (free) — optional in development, required in production

### 1. Install

```bash
npm install
```

### 2. Create the database

Apply the migrations in filename order — in the Supabase SQL editor, or with the Supabase CLI:

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

`supabase/migrations/*.sql` is the authoritative schema history: nullable guest `donor_id`, guest contact columns, `needs_review`, `profiles.role`, audit timestamps, the `increment_karma` RPC, the `listings` storage bucket, the RLS grants, and two lockdown migrations that keep guest contact details and handover codes away from the `anon` role — one revoking the sensitive listing columns, one narrowing the listing and claim row policies (see [Defence in depth](#defence-in-depth-the-database-layer)). `supabase/schema.sql` is an annotated snapshot of the original core tables.

### 3. Configure the environment

```bash
cp .env.example .env.local
```

| Variable | Where it is used |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser + server Supabase clients |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Session-scoped client (RLS applies) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only: guest listing writes, admin routes, `increment_karma` |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Renders the Turnstile widget on `/list` |
| `TURNSTILE_SECRET_KEY` | Server-only: verifies the token in `POST /api/listings` |

If `TURNSTILE_SECRET_KEY` is missing, guest listings are **refused in production** and skipped with a warning in development — the guest write path uses the service-role client, so it fails closed rather than trusting unverified traffic.

### 4. Create an admin

Admin routes require `profiles.role = 'admin'`:

```sql
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```

### 5. Run

```bash
npm run dev        # http://localhost:3000
npm run lint       # ESLint
npx tsc --noEmit   # type check
npm run build      # production build
npm start
```

### Try the flow

1. Open `http://localhost:3000` and browse the listings.
2. **+ List item**: sign up first to earn points, or list as a **guest** (name + phone + Turnstile). Choose *First Come, First Served* or *Manual Selection*.
3. Guest listings wait in `/admin/review` — they only appear publicly once approved.
4. Sign up a recipient account in a second browser profile, open the item, **I Want This** (pickup = free, courier = pay the distance fee).
5. `/dashboard` shows the claim — pay fee / confirm pickup / confirm receipt.
6. `/admin/queue` lists what needs coordinating: dispatch the courier, set the handover date, phone the donor.
7. The recipient closes the handover: once the arranged date arrives they type the handover code into **Confirm receipt**, which flips claim + item to `delivered`, lands the donor's point, and unlocks the **Impact Wall** story. For a **guest donation** the donor has no dashboard to show the code on, so the admin reads it out of `/admin/claims` (it is the guest's submission code) or closes the claim themselves. If the recipient can't or won't, an admin phones the donor and marks it delivered — the donor has no self-confirm button, because a donor reporting their own handover proves nothing.

---

## Project structure

```
reloved/
|- src/
|  |- app/
|  |  |- (public)/                # Everything a visitor can reach
|  |  |  |- page.tsx              # Landing + browse
|  |  |  |- browse/               # Search / category filters
|  |  |  |- list/                 # Step 1 - donor creates a listing
|  |  |  |- items/[id]/           # Step 2 - item detail + claim
|  |  |  |- dashboard/            # My listings, my claims, claim actions
|  |  |  |- impact/               # Impact wall (thank-you stories)
|  |  |  |- signin/ signup/ verify/
|  |  |  `- donate/ how-it-works/
|  |  |- admin/                   # Guarded ops console
|  |  |  |- queue/ claims/ review/ listings/ users/ stories/ dashboard/
|  |  |  `- AdminGuard.tsx
|  |  `- api/                     # REST route handlers (see API reference)
|  |     |- auth/{signup,signin,signout,me,verify-otp,resend,callback}
|  |     |- listings/route.ts  listings/[id]/route.ts  listings/upload/route.ts
|  |     |- claims/route.ts    claims/[id]/route.ts
|  |     |- admin/{queue,claims,claims/[id],dispatch/[claimId],review,listings,users,stats}
|  |     |- stories/route.ts      impact/stats/route.ts
|  |     `- health/route.ts       delivery/quote/route.ts
|  |- components/                 # Navbar, AuthCard, MyListings, ClaimsList, ...
|  |- lib/
|  |  |- api.ts                   # typed fetch client for every route
|  |  |- auth-api.tsx             # AuthProvider (cookie session, client side)
|  |  |- auth.ts                  # requireAuth() for route handlers
|  |  |- admin-auth.ts            # requireAdmin() (profiles.role = 'admin')
|  |  |- mappers.ts               # row -> API shape + field visibility rules
|  |  |- types.ts                 # shared domain types
|  |  |- delivery.ts              # Naira fee tiers, handover codes
|  |  |- rate-limit.ts            # in-memory per-IP throttle for guest writes
|  |  |- turnstile.ts             # server-side Turnstile verification
|  |  `- supabase/server.ts       # anon / session / admin / redirect clients
|- supabase/
|  |- migrations/                 # authoritative, ordered schema history
|  `- schema.sql                  # annotated snapshot of the core tables
|- .env.example
|- scripts/
|  |- smoke-claim-flow.mjs        # end-to-end claim / points / PII check
|  |- reconcile-claims.mjs        # repairs claim/listing rows left disagreeing by older bugs
|  |- reset-data.mjs              # empties the database + both storage buckets (dry run by default)
|  |- guest-quarantine-check.mjs  # guest submission / photo quarantine contract check
|  `- fake-supabase.mjs          # PostgREST + Storage stub used by the check above
`- package.json
```

---

## SEO, link previews & GEO

Everything a crawler or a chat client reads comes from one module, `src/lib/seo.ts`.

| Surface | Source |
| --- | --- |
| Title, description, canonical, OG + Twitter card per page | `pageMetadata({ title, path })` |
| Item pages | `listingMetadata()` + `src/app/(public)/items/[id]/opengraph-image.tsx` |
| Site-wide share card (1200×630 PNG) | `src/app/og.png/route.tsx` |
| Structured data | `organizationJsonLd()`, `websiteJsonLd()`, `listingJsonLd()`, `breadcrumbJsonLd()`, `faqJsonLd()` rendered through `<JsonLd>` |
| `/sitemap.xml` | static pages + every live item — `src/app/sitemap.ts`, cached 1h |
| `/robots.txt` | private paths blocked, AI crawlers named — `src/app/robots.ts` |
| `/llms.txt` | prose summary for assistants — `src/app/llms.txt/route.ts` |
| `www.reloved.ng` → `reloved.ng` | `redirects()` in `next.config.ts` |

Where the marketplace operates (region, city, coordinates) is the `GEO` constant —
it feeds the `geo.*` meta tags, `areaServed` in the structured data and `/llms.txt`.

Rules that are easy to break:

- **Canonicals are per page, never in the root layout.** Metadata set on a layout is
  inherited by every route, so a canonical there marks the whole site as a duplicate of
  the home page.
- **Item pages read their listing on the server** (`getPublicListing`, `use cache`) and
  hand it to the client component as `initialListing`. That is what puts the title,
  description and location into the first response — preview bots never run JavaScript.
- **The share card re-encodes the photo.** Uploads are WebP and the renderer behind
  `ImageResponse` cannot decode WebP, so the card converts with `sharp` (already present
  as a Next.js dependency) and only ever fetches from the Supabase public bucket.
- **Nothing awaiting review is published anywhere.** Unapproved items are absent from
  the item page, the share card, the sitemap and `/llms.txt` — the same rule the API and
  the row-level security policies enforce.
- **A missing item answers `noindex`.** With Cache Components the status stays `200`
  once streaming has started (documented Next.js behaviour), so `noindex` is what keeps
  dead item URLs out of search results.

---

## API reference

All routes return JSON. Errors return `{ "error": string }` with an appropriate 4xx/5xx status. There are no bearer tokens — the Supabase session lives in an HttpOnly cookie, so browser calls are authenticated automatically and `curl` calls need `-c/-b cookies.txt` (see `POST /api/auth/signin`).

### Health

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/health` | - | Liveness check `{ ok, service, time }` |

### Auth

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/auth/signup` | - | Create account -> `{ user, needsVerification }` |
| POST | `/api/auth/signin` | - | Sign in -> `{ user }` + session cookie (401 on bad credentials) |
| POST | `/api/auth/verify-otp` | - | `{ email, token }` — confirm the signup OTP, signs the user in |
| POST | `/api/auth/resend` | - | Re-send the confirmation email (429 when rate-limited) |
| GET | `/api/auth/callback?code=` | - | Email-link target; exchanges the code for a session cookie |
| POST | `/api/auth/signout` | cookie | Clears the session cookie |
| GET | `/api/auth/me` | cookie | Current user, or `{ user: null }` |

`user` is always the **public** shape (`id, name, email, phone, karmaPoints, createdAt`) — never a password or token.

```bash
curl -c cookies.txt -X POST http://localhost:3000/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"name":"Ada","email":"ada@example.com","password":"secret1","phone":"+2348012345678"}'
# -> { "user": { "id":"...", "karmaPoints":0, ... }, "needsVerification": true }
```

### Listings

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/listings?q=&category=` | - | Public browse: `available` **and** approved listings, donor contact details and handover codes stripped |
| GET | `/api/listings?mine=true` | cookie | The caller's own listings, owner view (contact + handover code included) |
| GET | `/api/listings/:id` | optional | Single listing; owner view for the donor, public view for everyone else (404 while awaiting review) |
| POST | `/api/listings` | optional | Create listing -> 201 `{ item }`. Body: `donorName, title, description?, category, condition, location, originStory?, photos[], estimatedValue, valueCurrency, selectionMethod`. Guests (no session) must also send `donorPhone` and a `turnstileToken` |
| POST | `/api/listings/upload` | optional | `multipart/form-data` with up to 5 images (3 MB each) -> `{ urls, staged }`. Signed-in donors get public `listings` URLs; guests get staged refs (`guest-uploads/guest/...`) in the private bucket, throttled per IP |
| GET | `/api/guest/submission?code=` | - | A guest's only way back to a submission they have no account for: the 6-digit code -> `{ submission }` with status `pending \| live \| rejected`, submitted/reviewed dates and the live listing id. No contact details. `404` for an unknown code, 10 lookups per 10 minutes per IP |

Guests are locked to `selectionMethod: "fcfs"`. Their submission goes to `guest_listings`, not `listings`, so it has no public id and no live detail page: `POST` answers `201` with the provenance code, `503` if the quarantine migration is missing. It becomes a real listing only when an admin approves it.

### Claims

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/claims?listingId=&status=` | cookie | The caller's own claims, optionally filtered |
| POST | `/api/claims` | cookie | Apply for an item -> 201 `{ claim, listing }`. Body: `{ listingId, deliveryMethod: "pickup" \| "courier" }` |
| PATCH | `/api/claims/:id` | cookie | Advance a claim (see actions below) |

**PATCH actions** — body `{ "action": ..., "code"?: ... }`:

| Action | Who | Effect |
| --- | --- | --- |
| `choose` | Donor | Manually pick this claim -> claim `locked`, listing `locked` |
| `pay` | Recipient | Courier fee paid -> claim `paid` |
| `confirm_pickup` | Recipient | Item handed over / collected -> `pickup_confirmed` |
| `confirm_receipt` | Recipient (with `code`) **or** donor | `locked`/`paid`/`pickup_confirmed`/`in_transit` -> `delivered`, **+1 point to the donor, once** |
| `dispatch` | — | **Rejected (403)** — dispatching is an admin action (`POST /api/admin/dispatch/:claimId`) |

`code` is the 6-digit handover code: **required** for the recipient's `confirm_receipt` on every listing, guest listings included (a wrong code is rejected with `403`, a missing one with `400`). A guest listing has no code on the listing row — the guest's submission code stays in the quarantine table and `confirm_receipt` resolves it from there, which is exactly why an admin can read it out. There is no donor confirmation: the code is theirs, so asking them for it proves nothing. Admins close a handover through `/api/admin/claims/:id`. See [Privacy: who can see what](#privacy-who-can-see-what) and [Closing the gaps](#closing-the-gaps-what-an-admin-can-do-at-every-step).

### Delivery

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/delivery/quote` | - | Reserved for live courier quotes; currently `503` |

### Stories & impact

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/stories` | - | Impact Wall entries |
| POST | `/api/stories` | cookie | Post a thank-you story for one of your own delivered claims -> 201 `{ story }` |
| GET | `/api/impact/stats` | - | Public counters: items reloved, points earned, value passed on |

### Admin

Every route below runs through `requireAdmin()` (`profiles.role = 'admin'`): `401` without a session, `403` for non-admins.

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/admin/queue` | Claims in `locked`/`paid`/`pickup_confirmed` awaiting coordination, with donor phone |
| GET | `/api/admin/claims?status=` | All claims, joined with listing and donor details |
| PATCH | `/api/admin/claims/:id` | `{ arrangedDate?, adminNotes?, releaseBack?, markDelivered? }` — `markDelivered` only on an open handover (`locked`/`paid`/`pickup_confirmed`/`in_transit`) and **awards the donor's point exactly like a recipient confirm**; `releaseBack` is refused (`409`) once delivered |
| POST | `/api/admin/dispatch/:claimId` | Dispatch -> claim and listing `in_transit` — **never awards points** |
| GET | `/api/admin/review` | **Everything that is waiting**, from both places it can live: guest submissions (`guest_listings.review_status = "pending"`) and listings already in `listings` with `needs_review = true` (pre-quarantine guest intake, plus anything an admin takes down). Each row carries its `source` (`guest` or `listing`), the donor phone, provenance code, every photo and `photoCount` — the submitted total, so a photo that could not be signed is visible rather than silently missing. Guest photos are one-hour signed URLs; a flagged listing's photos are already public |
| PATCH | `/api/admin/review` | `{ id, action: "approve" \| "remove" }` — for a guest submission `promote_guest_listing()` creates the public listing and stamps `reviewed_by`/`reviewed_at` (idempotent), `reject_guest_listing()` keeps an audit row and deletes the photos; for a flagged listing `approve` only clears `needs_review` (that row *is* the listing, so no duplicate can appear) and `remove` deletes it, answering `409` when the database refuses because the item is part of a closed handover |
| GET | `/api/admin/listings` | Every listing, admin view; guest contact details and the provenance code are read through `guest_listing_id`. `?code=482913` resolves a quoted guest code to its submission: `submissions[]` (status, `reviewedByName`, `reviewedAt`) plus `pendingSubmissions[]` for anything not reviewed yet, so "who approved this?" has an answer |
| PATCH | `/api/admin/listings` | `{ id, action: "quarantine" \| "restore" }` — the take-down switch. `needs_review = true` hides a live listing from every public read at once and returns it to the review queue; `restore` clears it. Reversible, deletes nothing (a delivered handover is delete-protected in the database), and nothing in the app can publish a listing any other way |
| GET | `/api/admin/users` | Profiles with karma and claim counts |
| GET | `/api/admin/audit` | Deleted accounts from the service-role-only `account_deletions` table, with the listings/claims/stories that were kept (`?limit=` up to 200) |
| GET | `/api/admin/stats` | Queue counters and the value of available inventory. `pendingReview` is guest submissions **plus** listings flagged in place, so the dashboard badge always equals what `/admin/review` lists (`flagged` and `guestPending` break the number down) |

---

## Privacy: who can see what

A guest types a phone number into a public form and every listing carries a handover code, so field visibility is a privacy boundary, not a UI detail. It is decided in exactly one place — `src/lib/mappers.ts` — and every listing route calls it with the viewer's role:

| Field | Public (browse, `/items/:id`) | Owner (`?mine=true`, own item page) | Admin (`/api/admin/*`) |
| --- | --- | --- | --- |
| `donorName`, title, photos, location, status | yes | yes | yes |
| `donorPhone`, `donorEmail` | **omitted** | yes | yes |
| `deliveryCode` | **omitted** | yes | yes |
| Unapproved listings | guest submissions are not in `public.listings` at all until an admin approves them; anything an admin flags by hand (`needsReview`) is hidden from the list, `404` on the detail route, and invisible to `anon` in the database | visible | visible |

Why each one:

- **Contact details.** A scraped phone number is a spam and safety problem for someone who never agreed to be published. Recipients never need the donor's number either — an admin coordinates every handover.
- **Handover code.** It is the proof that the item actually changed hands. The donor sees it on their dashboard (`Handover code: 482913 — show it only when you hand it over`), admins see it in the ops console for every claim (`/admin/claims` shows the code on the expanded claim, read from `listings.delivery_code` or, for a guest donation, from `guest_listings.delivery_code`), and the recipient only learns it at the handover. Typing it into **Confirm receipt** is what makes that button meaningful and what releases the donor's point. **Every listing has one, including guest listings** — a guest has no dashboard, so the admin reads the code out to the recipient (or closes the claim themselves after phoning the donor). A listing with no code anywhere (quarantine row deleted) is refused rather than waved through: the recipient is told to ask an admin. Only the recipient types the code and only the recipient or an admin can close a handover from the app. The donor cannot confirm their own handover — they own the code, so asking them for it would be asking them to copy a secret to themselves, and "I gave it away" is not evidence that anyone received it.
- **Unapproved listings.** Guest submissions are anonymous public content, so they are written to a quarantine table that only the service role can reach and are promoted into `listings` by an admin approving them on `/admin/review`. See [Guest submissions never enter `public.listings`](#guest-submissions-never-enter-publiclistings).

Handling rules for the ops team: use a guest's contact details only to coordinate that one handover, never copy them into a public field (listing, story, admin note — `adminNotes` are shown to the recipient), and delete the listing on `/admin/review` if it cannot be verified.

### Defence in depth: the database layer

Stripping fields in the mapper fixes the API. It does not fix PostgREST, which is a second door onto the same rows: with the project's anon key you can query `listings` and `claims` directly, without the API in the path at all. Every cookie-less request the app makes runs as that same `anon` role — the session client sends `Authorization: Bearer <anon key>` when there is no cookie, and that JWT's role claim is `anon` — so this is not a hypothetical attacker, it is the code path the public pages already use. Three things were open:

| Door | What `anon` could read, measured against the live project | Closed by |
| --- | --- | --- |
| Columns | `?select=donor_phone,delivery_code` on `listings` returned every guest phone number and handover code | `20250110000000_revoke_sensitive_listing_columns.sql` |
| Rows | The `listings` policy was `to anon using (true)`. Flipping one listing to `needs_review = true, status = locked` still returned its title, photos and location to anon — the review queue was world-readable even though `/api/listings` hides it | `20250111000000_close_anon_read_side_doors.sql` |
| Rows | The `claims` policy was `to anon using (status = 'delivered')`, added so `/api/impact/stats` could count deliveries. A delivered claim handed anon `recipient_name`, `recipient_phone` and `admin_notes` — RLS filters rows, never columns | `20250111000000_close_anon_read_side_doors.sql` |

The fixes, in the same order:

1. **Columns.** Drop the table-level SELECT grant on `public.listings` and grant back an explicit safe column list. Postgres privileges are additive, so revoking a single column while the table grant is held is a no-op — the table grant has to go. Both public read paths select `PUBLIC_LISTING_COLUMNS` from `src/lib/mappers.ts` to match, and the detail route fetches the three sensitive columns in a second query **only for the owner**. A `select *` on an anon client fails once the grant is narrowed, which is why every public read names its columns.
2. **Listing rows.** `anon` now sees only `needs_review is false` rows, so the review queue stops being public. `authenticated` keeps `using (true)` — dashboards, the claim flow and owner views read every status — so this narrows one role instead of changing behaviour for signed-in users.
3. **Claim rows.** `anon` loses claim access entirely. `/api/impact/stats` was the only place that needed it, and it returns nothing but aggregates, so it now counts deliveries with the service-role client server-side. The public response is byte-for-byte the same; the difference is that the database no longer exposes claim rows to anonymous callers to render a number.

`authenticated` still holds table-level SELECT on `listings`, because the owner view and the `confirm_receipt` check read `delivery_code` through the session client. Treat the anon key as public — in every Supabase project it is — and do not count on it staying out of bundles: it is referenced only from `src/lib/supabase/server.ts`, so Next does not inline it into a client bundle today (verified by grepping `.next/static`), but that is a property of the import graph, not a control. The real boundary is the grants and policies above; the secrets-table split in the [Roadmap](#roadmap) closes the remaining `authenticated` gap.

**Applied to the live project on 2026-12-08** with `supabase db push --remote` (migrations `20250110000000` → `20250115000000`), and the same push is the deploy path from now on — no pasting into the SQL editor, which is how the schema drifted in the first place. Re-verify in one pass; each command should now print the `after` line instead of the leak (`ANON` = `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `URL` = `NEXT_PUBLIC_SUPABASE_URL`):

```bash
# 1. columns — before: [{"donor_phone":"07012345678","delivery_code":"164292"}]
curl "$URL/rest/v1/listings?select=donor_phone,delivery_code&limit=1" \
  -H "apikey: $ANON" -H "Authorization: Bearer $ANON"
# after: {"code":"42501","message":"permission denied for table listings"}

# 2. listing rows — before: title and photos of unapproved items
curl "$URL/rest/v1/listings?select=id,title,needs_review&needs_review=is.true" \
  -H "apikey: $ANON" -H "Authorization: Bearer $ANON"
# after: []

# 3. claim rows — before: recipient name, phone and admin notes
curl "$URL/rest/v1/claims?select=recipient_name,recipient_phone,admin_notes" \
  -H "apikey: $ANON" -H "Authorization: Bearer $ANON"
# after: {"code":"42501","message":"permission denied for table claims"}

# and the app must be unaffected:
curl localhost:3000/api/listings && curl localhost:3000/api/impact/stats
node scripts/smoke-claim-flow.mjs
```

Deploying it surfaced one more defect, now fixed: the live database had `listings.description` as `NOT NULL` although no migration ever set that (the base schema declares it nullable and the only `set not null` statements in the chain are on `donor_name`, `recipient_name` and `listing_title`) — a hand edit in the SQL editor. It broke two paths, because both write `NULL` when the field is left blank: `POST /api/listings` (`description: z.string().optional()`) and `promote_guest_listing()`, which copies the value verbatim and so failed the whole approval with `23502`. `20250113000000_listings_description_nullable.sql` drops the constraint, so production matches the schema the migrations describe. That is the practical argument for the `db push` deploy path: a hand-edited constraint is invisible to `git`, and only a real approval against the real database caught it.

### Guest submissions never enter `public.listings`

A guest has no session, so their row cannot be inserted under RLS — `with check (auth.uid() = donor_id)` can never pass — so the API writes it with the service-role client, which bypasses RLS. That makes the guest write the most privileged operation in the app. Until `20250112000000` the row landed in the same table the public reads from, kept out of view by a boolean and an app-level filter, which is one mistake away from publishing an unmoderated listing with a stranger's phone number attached. A boolean is not a boundary.

`20250112000000_guest_listing_quarantine.sql` gives guest submissions their own table:

- `guest_listings` is RLS-enabled with **no policies**, and revoked from `anon` and `authenticated`, so the only role that can read a submission is `service_role` — i.e. the API. The revoke matters more than the missing policy: Supabase grants `ALL` on new public tables to `anon`/`authenticated` by default, and privileges are additive, so a policy added by mistake later still cannot re-open the table. The migration also revokes `execute` on the promote/reject functions from `PUBLIC`, `anon` and `authenticated` — Postgres grants function execute to `PUBLIC` by default, which would have let an anonymous caller RPC their own approval.
- `POST /api/listings` writes guests here and nowhere else. The donor's phone, email and 6-digit code never reach `listings`: `promote_guest_listing()` copies the public fields only. That also closes the `authenticated` column gap for guest PII, because a signed-in user holding the anon key can no longer read a guest's phone out of `listings` — it is not there.
- Approving on `/admin/review` calls `promote_guest_listing(id, admin_id)`: one transaction that inserts the listing (`donor_id = null`, `guest_listing_id = <submission>`, `status = 'available'`, `needs_review = false`) and marks the submission `promoted`, stamping `reviewed_by` and `reviewed_at`. Nothing else in the codebase calls it: there is no cron, no trigger and no guest-reachable RPC (the execute grant is revoked from `anon` and `authenticated`), so a guest submission can only go live because a named admin clicked approve — and the row records which one. It is idempotent, so a double-click returns the same listing instead of a duplicate. Rejecting calls `reject_guest_listing()`, which keeps the row as an audit record, stamps the same two columns and deletes its photos.
- **The code is the traceability key.** The guest is shown `guest_listings.delivery_code` once ("quote this if you ever need to change or remove it") and the review screen shows it to the admin. `GET /api/admin/listings?code=482913` resolves a quoted code to that submission and the listing promoted from it, and a claim traces back with `claims.listing_id → listings.guest_listing_id → guest_listings`. For a guest listing the code is provenance, not authorisation: the recipient never sees it, and `confirm_receipt` only compares codes on listings that have a `donor_id`. The guest can also check it themselves later — `GET /api/guest/submission?code=482913` answers with the outcome (`pending`, `live` or `rejected`) and the live listing id, and nothing about who donated.
- A promoted guest listing has no `delivery_code`, so `listings.delivery_code` is nullable from this migration on. Signed-in donors still always get one.
- If the migration has not been applied, `POST /api/listings` answers `503` and logs which file to apply — it never falls back to writing guests into `listings`.

Measured on the live project **before** applying it (anon key, no session):

```bash
curl "$URL/rest/v1/guest_listings?select=*" -H "apikey: $ANON" -H "Authorization: Bearer $ANON"
# before: {"code":"PGRST205","message":"Could not find the table 'public.guest_listings' in the schema cache"}
# after:  {"code":"42501","message":"permission denied for table guest_listings"}
```

**Photos are quarantined too.** Until `20250112000000` the row was private but the *picture* was not: a guest upload went straight into the public `listings` bucket, so an abusive image was reachable by URL before any admin saw it. Guest uploads now land in `guest-uploads`, a bucket created with `public = false`, RLS enabled and **no policies**, and `POST /api/listings/upload` answers a guest with a staged ref (`guest-uploads/guest/...`) instead of a URL — there is no public address to leak, guess or share. `/admin/review` exchanges those refs for one-hour signed URLs, and approving downloads each object, uploads it into `listings` and only then calls `promote_guest_listing(..., p_photos => public_urls)`; if a photo cannot be moved the API answers `502` and publishes nothing, so a listing never goes live pointing at images we could not carry over. Rejecting deletes the staged objects. The photo contract is strict in both directions: a guest may only submit staged refs, a signed-in donor may only submit public `listings` URLs, so neither shape can be smuggled past the API.

```bash
# the staging bucket must not be public (run in the SQL editor)
select id, public from storage.buckets where id = 'guest-uploads';
# after: guest-uploads | false
```


---

## Guest listings

No account, no dashboard, no email — so the listing is the whole relationship:

1. `POST /api/listings/upload` puts up to 5 photos in the private `guest-uploads` bucket under `guest/` (per-IP throttle, type/size caps) and returns staged refs, not URLs — an unapproved guest photo has no public address at all.
2. `POST /api/listings` requires `donorPhone` and a Turnstile token. The token is verified **here**, not in a separate pre-flight call: Turnstile tokens are single-use, and burning one in a verification-only endpoint left the real write unverifiable.
3. The row is written through the service-role client (guests have no session) into `guest_listings`, the service-role-only quarantine table, and is therefore double-gated: per-IP fixed-window throttle (3 guest listings/hour, 10 uploads/hour) plus the fail-closed Turnstile check.
4. Nothing is public yet — not the row and not the photos. An admin approves the submission on `/admin/review`: the photos are copied into the public `listings` bucket, then `promote_guest_listing()` creates the listing with the **public fields only**; the guest's contact details and code stay behind in `guest_listings`. The review card shows **every** uploaded photo at once (a 2/3-up grid, `object-contain` so nothing is cropped and no damage hides at an edge) and any of them opens full screen — the original file, `unoptimized`, with arrow/Escape keys, a thumbnail strip and an "Open original" link, which is the only place an admin can judge a scratch or a serial number properly.
5. Guests are locked to first-come-first-served selection — there is no donor dashboard from which to pick an applicant.
6. Claims on a guest listing are coordinated by an admin: the ops queue reads the guest's phone number from the submission (the listing itself has none), the admin calls the donor, arranges the handover and dispatches. The handover code is not lost with the donor account — it is the guest's submission code, kept in `guest_listings`, shown to the admin on the claim in `/admin/claims`, and read out to the recipient so they can close the handover themselves (or the admin closes it). So the code gate applies here too; guest listings are not an exemption.
7. **No donor account means no point to award.** Points live on `profiles`, so a guest listing that gets delivered simply has nobody to credit. That is why the point-awarding step is skipped for `donor_id = null`.


---

## Data model

Shared TypeScript types live in `src/lib/types.ts`; Postgres rows are translated by `src/lib/mappers.ts`.

- **Profile / User** — `id, name, email, phone?, karmaPoints, role (user|admin), createdAt`
- **Listing** — `id, donorId?, donorName, donorPhone?, donorEmail?, title, description, category, condition, location, originStory, photos[], estimatedValue, valueCurrency, selectionMethod (fcfs|manual), status, needsReview, lockedClaimId?, lockedByName?, deliveryCode?, guestListingId?, createdAt`. A guest listing has no `donorId`, no contact details and no `deliveryCode`: those live on its submission row.
- **GuestSubmission** (`guest_listings`, service role only) — `id, donorName, donorPhone, donorEmail, deliveryCode, title, description, category, condition, location, originStory, photos[], estimatedValue, valueCurrency, reviewStatus (pending|promoted|rejected), promotedListingId?, reviewNote?, reviewedBy?, submittedIp?, createdAt`. The quarantine row behind every guest listing; admins reach it through `listings.guest_listing_id`, the public cannot reach it at all. `GET /api/guest/submission?code=` exposes only `code, title, category, location, review_status, created_at, reviewed_at, promoted_listing_id` from this row — never the donor's contact details.
- **Claim** — `id, listingId, recipientId, recipientName, deliveryMethod (pickup|courier), status, isChosen, arrangedDate?, adminNotes, releasedAt?, createdAt`
- **ThankStory** — `id, listingId, listingTitle, donorName, recipientName, note, photo, createdAt`

**Statuses**

- Listing: `available -> locked -> in_transit -> delivered`
- Claim: `pending -> locked -> paid (courier) -> pickup_confirmed -> in_transit -> delivered -> story_shared`

**Categories:** Furniture, Clothes, Kids & Baby, Electronics, Kitchen, Books, Shoes & Bags, Other.

---

## Domain rules

Enforced server-side in the route handlers:

1. **Listing is always free for the donor** — donors never pay delivery.
2. **FCFS auto-lock** — the first claim on an `fcfs` listing while `available` becomes `locked`/`isChosen` and locks the listing.
3. **Manual pick** — claims stay `pending` until the donor calls `choose`.
4. **You cannot claim your own listing** (`400`).
5. **One claim per recipient per listing** (`409`, also enforced by a unique index).
6. **Courier fees are distance-based** and paid by the recipient; **pickup is free**.
7. **A handover is confirmed once, by either of two parties.** `increment_karma` is reached only after a conditional update actually transitions the claim out of an open state (`locked`/`paid`/`pickup_confirmed`/`in_transit`), so a repeat submit is a no-op returning the already-delivered claim (`200`) instead of an error, and a donor can never be credited twice. The two confirmers are the recipient (`confirm_receipt` + handover code) and an admin (`markDelivered`); both credit the same single point, a donor can never confirm their own handover, guest handovers credit nobody, and dispatching awards nothing — an item that never arrives must not mint points.
8. **Receipt confirmation always needs the handover code**, guest listings included (see [Privacy](#privacy-who-can-see-what)). A guest listing resolves its code from `guest_listings` instead of `listings`, which is how an admin can read it out to the recipient; a listing with no code anywhere is refused (`403`) and routed to the admin rather than accepted on the recipient's word. The donor is never asked for it — the code is theirs — and an admin confirms through the admin route. `locked` is an accepted starting state on purpose: FCFS listings lock the moment they are claimed, and plenty of handovers happen face to face right then.
9. **A delivered handover is closed for good** — `releaseBack` is refused (`409`) once a claim is `delivered` — and an unchosen `pending` claim cannot be marked delivered (`409`) either.
10. **Dispatch is admin-only.** `dispatch` sent to the user-facing claims route returns `403`.
11. **Passwords and tokens never leave the server** — all responses use the public user shape.
12. **A completed handover cannot be deleted, only purged** — the database itself refuses to delete a listing whose claim reached `delivered`, the claim that recorded it, or the guest submission a live listing still points at. History that must genuinely go goes through `public.purge_listing()` / `public.purge_closed_handovers()`, service role only. See [A received item cannot be deleted](#a-received-item-cannot-be-deleted).
13. **Deleting a person keeps their items** — `listings.donor_id` and `claims.recipient_id` are `on delete set null`, never cascade, so closing an account unlinks the listing and the claim (names, phones and status intact) instead of taking them. Every deletion is recorded with the ids of what was kept in `account_deletions`, visible on `/admin/users`. Erasing the items as well is a purge, not a delete. See [Deleting a person keeps their items](#deleting-a-person-keeps-their-items).

### Closing the gaps: what an admin can do at every step

Every handover state has an admin override, because the two parties are a donor who may never open the app again and a recipient holding a phone. Nothing in the flow depends on them both turning up, and nothing is confirmed on one party's word:

| Gap | Who gets stuck | What the admin does | What it writes |
| --- | --- | --- | --- |
| No handover arranged | Item `locked`, nobody has called anyone | Set the handover date on `/admin/claims` | `claims.arranged_date`, `admin_notes` |
| Recipient has no code | Guest donation (no donor dashboard), or a donor who never opened theirs | Read the code out of `/admin/claims` | reads `listings.delivery_code` / `guest_listings.delivery_code` |
| Recipient goes quiet | Item handed over, claim still open | Phone the donor, then **Mark delivered** | `claims.status = delivered`, `delivered_at`, +1 point |
| Claim was a mistake | Wrong person locked the item | **Release back to available** | `claims.released_at`, listing back to `available` |
| Nobody can close it | Both parties gone, or no code on file | Mark delivered or release it — the admin is the last resort, never the default | as above |

A listing that should not be live can be taken down from `/admin/listings` (`PATCH /api/admin/listings { action: 'quarantine' }`): `needs_review = true` hides it from every public read in one statement and puts it back in the review queue, where it can be restored or deleted. That is the counterweight to approving a guest submission — before it, the console could publish an item and had no way at all to unpublish one, because `listings` deletes are deliberately refused once the item has been handed over.

The handover code is the audit key in both directions. A recipient proves receipt by typing the code the donor showed them; a guest who comes back weeks later ("I donated that table") proves it with the code from their success screen — `/admin/listings?code=` resolves it to `listings.guest_listing_id → guest_listings` (contact details, who reviewed it, when). One code, used to close a handover and to trace a listing back to a person, is why the code has to exist for every listing rather than being skipped where it is inconvenient.

### A received item cannot be deleted

`20250114000000_protect_completed_handovers.sql` makes "delivered" final in the database, not just in the API. Three `before delete` triggers refuse to delete:

| Row | Refused when | Why |
| --- | --- | --- |
| `listings` | it has a `delivered`/`story_shared` claim | the item was received, so the listing is the record of it |
| `claims` | it is `delivered`/`story_shared` | it is the proof the item changed hands |
| `guest_listings` | a listing still points at it | only copy of the guest's contact details and handover code |

Why triggers and not a route guard: **nothing in the app deletes a listing** — there is no delete endpoint — so every deletion of a closed journey comes from the SQL editor, a service-role script or a cascade, and the cascades are exactly where it happens silently. `claims.listing_id` is `on delete cascade`, so deleting a listing takes its claims with it, and an API route cannot see that path. The two foreign keys that used to make deleting a *person* take the item with it — `listings.donor_id` and `claims.recipient_id` — no longer cascade: see [Deleting a person keeps their items](#deleting-a-person-keeps-their-items).

Everything else stays deletable — spam listings, typos, abandoned claims, rejected submissions — and history that genuinely has to go (an erasure request, a test fixture) has one explicit exit, service-role only:

```sql
select public.purge_listing('<listing uuid>');  -- one item and its claims
select public.purge_closed_handovers();         -- every closed journey
```

Both set `reloved.purge_journey` for the transaction, which is the only signal the guards accept. `scripts/reset-data.mjs` and the smoke test's teardown use them; no app code does. A guest submission can also no longer disappear from under a live listing, so the guest handover code cannot go missing between the two rows and the "no code anywhere" refusal is only reachable for a listing that never had one.

Until the migration is applied to the live project the guards do not exist; the smoke test reports `SKIP  closed-journey delete guards` rather than pretending they passed.

### Deleting a person keeps their items

A listing is the record of an object that changed hands; an account is just a login. `20250115000000_keep_items_when_account_is_deleted.sql` makes the database behave that way, because until it existed the priority was inverted — `listings.donor_id` and `claims.recipient_id` were `on delete cascade`, so closing an account closed the item with it, and after 20250114000000 it did not even succeed: the cascade hit the completed-handover guard and the whole deletion failed. Erasing a person and keeping a handover looked mutually exclusive. They are not.

| Foreign key | Before | Now |
| --- | --- | --- |
| `listings.donor_id` | `on delete cascade` | `on delete set null` |
| `claims.recipient_id` | `on delete cascade`, `not null` | `on delete set null`, nullable |

What survives an account deletion: the listing (title, photos, `donor_name`, `donor_phone`, handover code, status) with `donor_id` null, and every claim on it with `recipient_id` null, `recipient_name` / `recipient_phone` and its `status` intact — a delivered claim stays delivered. An unlinked listing is exactly the shape of a guest listing (`donor_id` has been nullable since 20250106000000), so every read path already handles it, and the karma award path already guards with `if (listing.donor_id)`. `thank_stories` was never a problem: it has always used `on delete set null`.

Unlinking without a record would make "who donated this?" unanswerable, so a `before delete` trigger on `auth.users` writes `public.account_deletions` first — the id, email, name, role, when, who ran it, and **the ids of the listings, claims and stories that were kept**:

| Column | Holds |
| --- | --- |
| `deleted_user_id` | the id that is now gone (unique, one row per person) |
| `email`, `name`, `role` | who they were; the email read from the auth row, which is the only moment it is still visible |
| `listing_ids`, `claim_ids`, `story_ids` | the rows that were kept — the link back from an item to a person |
| `deleted_by`, `deleted_at` | `auth.uid()` when someone was signed in, otherwise null (scripts, the auth admin API) |

A profile deleted directly (without its auth row) is still audited by a second trigger on `profiles`, which is also where the email is readable in that path; both writers are `on conflict do nothing`, so the cascade pair writes one row. The table has RLS on and no policies and its grants are revoked from `anon`/`authenticated` — `/api/admin/audit` (service role, admin-gated) is the only way in, and `/admin/users` shows the trail under "Deleted accounts". A pristine copy of the phone is deliberately *not* kept there: the operational contact already survives on the item.

So the two rules compose: **deleting a person unlinks, deleting an item is refused, deleting both is a purge.** If an account and everything it listed has to genuinely go, that is `purge_listing()` per item plus `delete from public.account_deletions where deleted_user_id = ...` — the erasure, spelled out.

Until this migration is applied the smoke test reports `SKIP  account deletion keeps the item` rather than pretending it passed.

### Naira courier fee tiers

| Distance | Fee |
| --- | --- |
| <= 3 km | 1,200 N |
| <= 7 km | 2,000 N |
| <= 15 km | 3,200 N |
| <= 30 km | 5,000 N |
| > 30 km | 5,000 N + 150 N/km over 30 |

---

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Dev server (webpack) |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npx tsc --noEmit` | Type check |
| `node scripts/smoke-claim-flow.mjs` | End-to-end claim flow against a running server: handover code gate (signed-in **and** guest listings, wrong/missing code), points awarded once, donor cannot self-confirm, admin close credits the point, admin dispatch awards nothing, PII hidden, the database refuses to delete a delivered listing, a delivered claim or a guest submission still backing a listing, and deleting an account unlinks its items and leaves an audit row (last two report `SKIP` until `20250114000000` / `20250115000000` are applied). Creates and deletes four throwaway users plus a throwaway account |
| `node scripts/reconcile-claims.mjs [--apply]` | Dry run by default. Re-derives each listing's status from its claim and repairs rows left disagreeing by the pre-service-role bugs (a `locked` claim on an `available` listing, a `delivered` claim on an undelivered one). Safe to re-run |
| `node scripts/reset-data.mjs [--apply]` | Dry run by default. Empties `thank_stories`, `claims`, `listings` and `guest_listings`, deletes every auth user except admins (`--no-keep-admins` to wipe them too), then walks and empties both storage buckets. Closed handovers are purged first through `public.purge_closed_handovers()`, because the delete guards refuse to remove them row by row. `--keep a@b.com,c@d.com` preserves extra accounts, `--keep-storage` leaves the photos. Hard delete — there is no undo |
| `node scripts/guest-quarantine-check.mjs` | Guest submission + photo quarantine contract, against a stub PostgREST/Storage (`scripts/fake-supabase.mjs`) so no database is needed: staged refs, signed review URLs, copy-on-approve, 502 on an unreadable photo, reject deletes photos, guest code lookup |

---

## Roadmap

- Live courier quotes and payment (Paystack/Flutterwave) instead of a manually coordinated fee
- Purge orphaned staged photos: a submission nobody ever reviews keeps its objects in the private bucket forever (unreachable, but still billed)
- SMS/WhatsApp notifications for guest donors, who have no dashboard to watch
- Automatic purge of guest contact details once a listing is delivered or removed
- Split `donor_phone`, `donor_email` and `delivery_code` out of `listings` into a `listing_secrets` table with an owner-only RLS policy, so even `authenticated` cannot read another donor's handover code
- Narrow `anon` on `thank_stories` as well: the Impact Wall is public by design, but the rows also expose `claim_id` and `recipient_id` UUIDs, and `GET /api/stories` selects `*` where an explicit column list would do
- Safe Spot directory with geolocation
- Cluster-wide rate limiting (the current limiter is per-process)

---

MIT (c) Reloved