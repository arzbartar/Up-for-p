/**
 * Serialize a JSON-LD object for a <script type="application/ld+json"> tag.
 *
 * Plain JSON.stringify is NOT safe here: a value containing "</script>"
 * (e.g. in a recap or title typed into the admin panel) would close the
 * tag early and let the rest run as HTML/JS. Escaping "<", ">" and "&"
 * as unicode escapes keeps the JSON identical for parsers but inert for
 * the HTML tokenizer. U+2028/U+2029 are escaped for old JS engines.
 */
export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
