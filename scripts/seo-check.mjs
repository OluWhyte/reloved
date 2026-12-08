/**
 * SEO / link-preview / GEO contract check.
 *
 * Asserts what a search engine, a chat client's preview fetcher or an AI
 * crawler actually receives: canonicals, Open Graph and Twitter tags, the
 * per-item share card, the schema.org graph, `/robots.txt`, `/sitemap.xml`,
 * `/llms.txt`, the `www` → apex redirect, and that nothing awaiting admin
 * review is reachable.
 *
 * Usage:
 *   npm run dev &                 # or `next start` on a build
 *   node scripts/seo-check.mjs [baseUrl]      (default http://localhost:3000)
 *
 * Exits non-zero on the first failing contract, so it can gate a deploy.
 */
const BASE = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const ORIGIN = "https://reloved.ng";

let pass = 0;
const fails = [];

function check(name, ok, detail = "") {
  if (ok) {
    pass += 1;
    console.log(`PASS  ${name}${detail ? `  — ${detail}` : ""}`);
  } else {
    fails.push(`${name}${detail ? ` — ${detail}` : ""}`);
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

/** Pull every `application/ld+json` payload out of a rendered page. */
function ldBlocks(html) {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(
    (m) => m[1]
  );
}

/** Read `<meta {attr}="{key}" content="…">`. */
function meta(html, attr, key) {
  const re = new RegExp(
    `<meta ${attr}="${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}" content="([^"]*)"`
  );
  return html.match(re)?.[1] ?? null;
}

const listingsRes = await fetch(`${BASE}/api/listings`);
if (!listingsRes.ok) {
  console.error(`Could not read ${BASE}/api/listings — is the server running?`);
  process.exit(1);
}
const { items } = await listingsRes.json();
const listing = items[0];
if (!listing) {
  console.error("No public listing to test against — seed one item first.");
  process.exit(1);
}
console.log(`\nlisting under test: ${listing.id} — ${listing.title}\n`);

/* ---------------------------------------------------------------- home */
{
  const html = await (await fetch(`${BASE}/`)).text();
  check("home canonical is the apex domain", html.includes(`<link rel="canonical" href="${ORIGIN}"/>`));
  check("home og:image is absolute", meta(html, "property", "og:image") === `${ORIGIN}/og.png`, meta(html, "property", "og:image"));
  check("home og:image:width", meta(html, "property", "og:image:width") === "1200");
  check("home twitter:card", meta(html, "name", "twitter:card") === "summary_large_image");
  check("home geo.region", meta(html, "name", "geo.region") === "NG-LA");
  check("home ICBM", meta(html, "name", "ICBM") === "6.5244, 3.3792");
  check("home lang is en-NG", html.includes('<html lang="en-NG"'));

  const blocks = ldBlocks(html);
  check("home ships one JSON-LD graph", blocks.length === 1, `found ${blocks.length}`);
  if (blocks.length === 1) {
    const graph = JSON.parse(blocks[0]);
    const types = (graph["@graph"] ?? []).map((n) => n["@type"]);
    check("graph has Organization", types.includes("Organization"), types.join(","));
    check("graph has WebSite", types.includes("WebSite"));
  }
}

/* ---------------------------------------------------------------- item */
{
  const res = await fetch(`${BASE}/items/${listing.id}`);
  const html = await res.text();
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";

  check("item responds 200", res.status === 200, String(res.status));
  check("item title is the item", title.startsWith(listing.title), title);
  check("item canonical", html.includes(`<link rel="canonical" href="${ORIGIN}/items/${listing.id}"/>`));

  const ogImage = meta(html, "property", "og:image");
  check(
    "item og:image is the per-item card",
    !!ogImage && ogImage.includes(`/items/${listing.id}/opengraph-image`),
    String(ogImage)
  );
  check("item og:image:width 1200", meta(html, "property", "og:image:width") === "1200");
  check("item og:image:alt", !!meta(html, "property", "og:image:alt"));
  check(
    "item og:description carries item facts",
    (meta(html, "property", "og:description") ?? "").includes(listing.location),
    meta(html, "property", "og:description")
  );
  check("item twitter:image matches og:image", meta(html, "name", "twitter:image") === ogImage);

  // Preview bots do not run JavaScript: this must be in the first response.
  check("item HTML contains the title", html.includes(listing.title));
  check("item HTML contains the description", html.includes(listing.description.slice(0, 20)));
  check("item HTML contains the location", html.includes(listing.location));

  const nodes = ldBlocks(html)
    .map((b) => JSON.parse(b))
    .flatMap((p) => p["@graph"] ?? [p]);
  const product = nodes.find((n) => n["@type"] === "Product");
  check("item JSON-LD has Product", !!product);
  if (product) {
    check("product name is the item", product.name === listing.title, product.name);
    check("product price is 0 (free)", product.offers?.price === "0", String(product.offers?.price));
    check("product availability InStock", String(product.offers?.availability).endsWith("InStock"), product.offers?.availability);
    check("product url is the canonical", product.url === `${ORIGIN}/items/${listing.id}`);
    check("product has images", Array.isArray(product.image) && product.image.length > 0);
  }
  const crumbs = nodes.find((n) => n["@type"] === "BreadcrumbList");
  check("item JSON-LD has BreadcrumbList", !!crumbs && crumbs.itemListElement.length === 3);

  const cardUrl = ogImage.startsWith(ORIGIN) ? ogImage.replace(ORIGIN, BASE) : ogImage;
  const card = await fetch(cardUrl);
  check("share card is a PNG", card.headers.get("content-type") === "image/png", card.headers.get("content-type"));
  const buf = new Uint8Array(await card.arrayBuffer());
  const width = (buf[16] << 24) | (buf[17] << 16) | (buf[18] << 8) | buf[19];
  const height = (buf[20] << 24) | (buf[21] << 16) | (buf[22] << 8) | buf[23];
  check("share card is 1200x630", width === 1200 && height === 630, `${width}x${height}`);
  check("share card under 600KB (WhatsApp limit)", buf.byteLength < 600_000, `${buf.byteLength} bytes`);
}

/* ---------------------------------------------- not found / quarantine */
{
  // Cache Components flushes the shell before the item resolves, so `notFound()`
  // during streaming keeps the 200 status and renders the not-found UI (see
  // `app/api-reference/file-conventions/not-found`). `noindex` is what keeps
  // dead URLs out of search results.
  const missing = await (await fetch(`${BASE}/items/11111111-2222-3333-4444-555555555555`)).text();
  check("unknown item renders the not-found UI", missing.includes("isn’t here anymore"));
  check("unknown item is noindex", missing.includes('<meta name="robots" content="noindex'));
  check("unknown item does not also claim index,follow", !missing.includes('<meta name="robots" content="index, follow"'));

  const junk = await (await fetch(`${BASE}/items/not-a-uuid`)).text();
  check("malformed item id renders the not-found UI", junk.includes("isn’t here anymore"));
}

/* ---------------------------------------------------------- robots/txt */
{
  const txt = await (await fetch(`${BASE}/robots.txt`)).text();
  check("robots advertises the sitemap", txt.includes(`Sitemap: ${ORIGIN}/sitemap.xml`));
  check("robots host is a bare hostname", txt.includes("Host: reloved.ng"), txt.match(/Host:.*/)?.[0]);
  check("robots blocks /admin", txt.includes("Disallow: /admin"));
  check("robots blocks /dashboard", txt.includes("Disallow: /dashboard"));
  check("robots allows GPTBot", txt.includes("User-Agent: GPTBot"));
  check("robots allows PerplexityBot", txt.includes("User-Agent: PerplexityBot"));

  const llms = await fetch(`${BASE}/llms.txt`);
  const llmsText = await llms.text();
  check(
    "llms.txt is text/plain",
    llms.status === 200 && (llms.headers.get("content-type") ?? "").startsWith("text/plain"),
    String(llms.status)
  );
  check("llms.txt starts with the title", llmsText.startsWith("# Reloved"));
  check("llms.txt links the sitemap", llmsText.includes(`${ORIGIN}/sitemap.xml`));
  check("llms.txt lists key pages", llmsText.includes(`${ORIGIN}/browse`));
}

/* ------------------------------------------------------------- sitemap */
{
  const xml = await (await fetch(`${BASE}/sitemap.xml`)).text();
  check("sitemap lists the live item", xml.includes(`${ORIGIN}/items/${listing.id}`));
  check("sitemap lists the static pages", xml.includes(`${ORIGIN}/browse`) && xml.includes(`${ORIGIN}/how-it-works`));
  check("sitemap excludes /signin", !xml.includes(`${ORIGIN}/signin`));
  check("sitemap has lastmod on items", /<lastmod>\d{4}-/.test(xml));
}

/* ------------------------------------------------------- www redirect */
{
  // curl, not fetch: Node's fetch rewrites the Host header, so a rule that
  // matches on host would never fire in the test.
  const { execSync } = await import("node:child_process");
  const out = execSync(
    `curl -s -o /dev/null -w '%{http_code} %{redirect_url}' -H 'Host: www.reloved.ng' ${BASE}/browse`,
    { encoding: "utf8" }
  ).trim();
  const [code, location] = out.split(" ");
  check("www redirects permanently", code === "308", code);
  check("www redirects to the apex", location === `${ORIGIN}/browse`, String(location));
}

/* ------------------------------------------------------ per-page SEO */
{
  const browse = await (await fetch(`${BASE}/browse`)).text();
  check("browse canonical is /browse", browse.includes(`<link rel="canonical" href="${ORIGIN}/browse"/>`));
  check("browse og:title", (meta(browse, "property", "og:title") ?? "").startsWith("Browse Free Items"));

  const how = await (await fetch(`${BASE}/how-it-works`)).text();
  check("how-it-works canonical", how.includes(`<link rel="canonical" href="${ORIGIN}/how-it-works"/>`));
  check("how-it-works renders its FAQ", how.includes("Questions people ask") && how.includes("Is Reloved really free?"));
  const faq = ldBlocks(how).map((b) => JSON.parse(b)).find((n) => n["@type"] === "FAQPage");
  check("how-it-works has FAQPage markup", !!faq && faq.mainEntity.length >= 5);

  const signin = await (await fetch(`${BASE}/signin`)).text();
  check("signin is noindex", (meta(signin, "name", "robots") ?? "").includes("noindex"), meta(signin, "name", "robots"));
}

console.log(`\n${pass}/${pass + fails.length} checks passed`);
if (fails.length) {
  console.log(`\n${fails.map((f) => ` - ${f}`).join("\n")}`);
  process.exit(1);
}
