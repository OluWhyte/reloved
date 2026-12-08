/**
 * Inline `application/ld+json` block.
 *
 * The payload contains user-supplied text (listing titles, descriptions,
 * locations), and this is raw HTML injection by design — so `<` is escaped.
 * A guest who titles their item `</script><script>…` must not be able to break
 * out of the tag; `\u003c` is still valid JSON and still parses to the same
 * string, but the HTML parser never sees a closing script.
 */
export default function JsonLd({
  data,
}: {
  data: Record<string, unknown> | Array<Record<string, unknown>>;
}) {
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
