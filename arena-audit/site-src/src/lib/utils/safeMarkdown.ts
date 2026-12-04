import { Marked } from "marked";

/**
 * Markdown → HTML for admin-written recaps, without trusting the input.
 *
 * - Raw HTML inside the markdown is escaped (shown as text), never rendered.
 * - Links/images only allow http(s), mailto and relative URLs, so
 *   `[x](javascript:...)` or `data:` payloads can't run.
 * - External links get rel="nofollow noopener noreferrer ugc".
 *
 * Done at the renderer level instead of with DOMPurify because DOMPurify
 * needs a DOM, and this runs on Cloudflare Workers (no jsdom).
 */

function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const url = raw.trim();
  // Strip control chars / whitespace that browsers ignore inside schemes ("java\tscript:").
  const normalized = url.replace(/[-\u001F\u007F\s]+/g, "").toLowerCase();
  if (normalized.startsWith("/") || normalized.startsWith("#") || normalized.startsWith("./") || normalized.startsWith("../")) {
    return url;
  }
  if (/^(https?:|mailto:)/.test(normalized)) return url;
  // Bare relative paths without a scheme (e.g. "archive") are fine too.
  if (!/^[a-z][a-z0-9+.-]*:/.test(normalized)) return url;
  return null;
}

const md = new Marked({
  gfm: true,
  breaks: false,
  async: false,
  // Neutralise dangerous link/image targets before rendering.
  walkTokens(token) {
    if (token.type === "link" || token.type === "image") {
      token.href = safeUrl(token.href) ?? "#";
    }
  },
  renderer: {
    // Raw HTML in the markdown is shown as text, never rendered.
    html(token) {
      return escapeHtml(token.text);
    },
  },
  hooks: {
    postprocess(html) {
      // External links: don't pass SEO juice to stream sources, and isolate the opener.
      return html.replace(/<a href="(https?:[^"]*)"/gi, '<a href="$1" rel="nofollow noopener noreferrer ugc" target="_blank"');
    },
  },
});

export function renderSafeMarkdown(input: string): string {
  return md.parse(input, { async: false }) as string;
}
