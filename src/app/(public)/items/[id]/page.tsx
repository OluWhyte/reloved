import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { Listing } from "@/lib/types";
import {
  breadcrumbJsonLd,
  jsonLdGraph,
  listingJsonLd,
  listingMetadata,
  listingPath,
} from "@/lib/seo";
import { getPublicListing } from "@/lib/public-listing";
import JsonLd from "@/components/JsonLd";
import ItemDetailPage from "./item-detail";

/**
 * Navigations into an item page are expected to block: the title, the share
 * card and the `Product` markup all come from the database, and a preview bot
 * must see them in the first response.
 */
export const instant = false;

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const listing = await getPublicListing(id);

  if (!listing) {
    return {
      title: "Item not found",
      robots: { index: false, follow: true, googleBot: { index: false, follow: true } },
    };
  }

  return listingMetadata(listing);
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  const listing: Listing | null = await getPublicListing(id);

  // Not-found handling, honestly: with Cache Components the page shell is
  // flushed before this resolves, and Next.js documents that a `notFound()`
  // raised after streaming has started keeps the 200 status and renders the
  // not-found UI inside it. Next injects `<meta name="robots" content="noindex">`
  // for exactly that case, and the metadata above sets it too, so a dead or
  // unapproved item URL is dropped from the index rather than ranking as a
  // soft 404.
  if (!listing) notFound();

  return (
    <>
      <JsonLd
        data={jsonLdGraph([
          listingJsonLd(listing),
          breadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Browse", path: "/browse" },
            { name: listing.title, path: listingPath(listing.id) },
          ]),
        ])}
      />
      <ItemDetailPage initialListing={listing} />
    </>
  );
}
