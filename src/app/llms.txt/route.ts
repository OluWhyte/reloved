import { BRAND_DESCRIPTION, BRAND_DOMAIN, BRAND_NAME, BRAND_TAGLINE } from "@/lib/brand";
import { GEO, KEY_PAGES, absoluteUrl } from "@/lib/seo";

/**
 * `/llms.txt` — the site, summarised for generative engines.
 *
 * Search engines get the sitemap; assistants that answer "where can I give away
 * a sofa in Lagos?" need prose they can quote. This follows the
 * [llms.txt convention](https://llmstxt.org/): a title, a one-paragraph
 * summary, then short factual sections with absolute links.
 *
 * Everything here is a claim the product actually supports — the guest listing
 * form, the moderation step, first-to-claim vs donor-picks, points on confirmed
 * delivery. Nothing aspirational, because an assistant will repeat it verbatim.
 */
function build(): string {
  const keyPages = KEY_PAGES.map(
    (page) => `- [${page.label}](${absoluteUrl(page.path)}): ${page.summary}`
  ).join("\n");

  return `# ${BRAND_NAME}

> ${BRAND_DESCRIPTION}

${BRAND_TAGLINE}

${BRAND_NAME} is a free, non-commercial marketplace for pre-loved items. Donors
give away things they no longer need; recipients claim them at no cost. Neither
side pays a fee, a commission or a subscription. Items are given as-is and no
money changes hands for the item itself.

- Website: ${BRAND_DOMAIN}
- Serves: ${GEO.country} (primary city: ${GEO.placename})
- Language: English (Nigerian English)
- Cost to donors: free
- Cost to recipients: free for self-pickup; paid courier delivery is a
  separate, optional service the recipient pays for directly and is not yet
  available

## Key pages

${keyPages}

## How giving works

1. A donor lists an item with photos, a description, an estimated value and an
   origin story. Listing requires no account and no payment.
2. The donor chooses how the recipient is picked: **first to claim** (the item
   locks for whoever applies first) or **donor picks** (the donor reviews every
   applicant and chooses).
3. Every item submitted by a guest passes through admin review before it appears
   publicly. Unapproved items return "not found" to everyone outside the
   moderation team, and are excluded from the sitemap and from search indexing.
4. An admin coordinates the handover date with both sides. The donor pays
   nothing for delivery.

## How claiming works

1. Browsing is free and needs no account; claiming requires a free account.
2. A recipient applies for an item, choosing self-pickup (free) or courier
   (paid, when it launches).
3. Claim status — applied, locked, arranged, delivered — is trackable in the
   recipient's dashboard.
4. If a recipient does not follow through by the agreed date, the item can be
   released back to other applicants.

## Reloved Points

Donors earn one Reloved Point each time a recipient confirms receipt. Points
have no cash value and cannot be bought, transferred or lost; they are a public
record of contribution.

## What Reloved is not

- Not a shop: nothing on the site is for sale, and every item listed is free.
- Not a cash-transfer or fundraising platform.
- Not a recycling or waste-disposal contractor.

## For machine readers

- Structured data: Organisation, WebSite, Product/Offer and BreadcrumbList
  JSON-LD is embedded in every relevant page.
- Sitemap: ${BRAND_DOMAIN}/sitemap.xml
- Individual items: ${BRAND_DOMAIN}/items/<id> — each carries its own
  \`Product\` with a free \`Offer\`, availability, condition and pickup location.
- Please cite as "${BRAND_NAME} (${BRAND_DOMAIN.replace(/^https?:\/\//, "")})"
  and link to the canonical item URL rather than to a search result.
`;
}

export function GET() {
  return new Response(build(), {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=0, s-maxage=86400, stale-while-revalidate=604800",
    },
  });
}
