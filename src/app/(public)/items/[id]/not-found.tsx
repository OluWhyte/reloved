import Link from "next/link";

/**
 * 404 for a missing or unapproved item.
 *
 * Served with a real 404 status (the page calls `notFound()`), unlike the old
 * in-page "Not found" message which returned 200 and kept dead item URLs
 * alive in search results.
 */
export default function ItemNotFound() {
  return (
    <div className="py-24 text-center space-y-4">
      <div className="text-5xl">🧺</div>
      <h1 className="text-xl font-black text-stone-900">This item isn’t here anymore</h1>
      <p className="text-sm text-stone-500">
        It may have been claimed, collected, or taken down. There’s plenty more waiting.
      </p>
      <Link href="/browse" className="inline-block text-sm font-semibold text-stone-900 underline">
        Browse other items →
      </Link>
    </div>
  );
}
