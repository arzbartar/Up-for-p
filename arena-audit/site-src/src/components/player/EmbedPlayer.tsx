"use client";

/**
 * Renders a third-party embed (e.g. an embed.st <iframe>) pasted by the
 * admin into a match's "Embed code" field.
 *
 * We never render the pasted HTML directly (no dangerouslySetInnerHTML) —
 * admin input still shouldn't become arbitrary HTML/JS on the page. Instead
 * we pull out just the `src` (and `title`, if present) and build a real
 * React <iframe> with a fixed, safe set of attributes. If the admin pasted
 * a bare URL instead of a full <iframe> tag, that works too.
 */

function extractAttr(code: string, attr: string): string | null {
  const match = code.match(new RegExp(`${attr}\\s*=\\s*"([^"]*)"`, "i")) ?? code.match(new RegExp(`${attr}\\s*=\\s*'([^']*)'`, "i"));
  return match ? match[1] : null;
}

export function extractEmbedSrc(code: string): string | null {
  const trimmed = code.trim();
  if (!trimmed) return null;

  const srcAttr = extractAttr(trimmed, "src");
  if (srcAttr) return srcAttr;

  // Fallback: admin pasted a bare URL rather than a full <iframe> tag.
  try {
    const url = new URL(trimmed);
    if (url.protocol === "https:" || url.protocol === "http:") return trimmed;
  } catch {
    // not a bare URL either
  }
  return null;
}

export function EmbedPlayer({ embedCode }: { embedCode: string }) {
  const src = extractEmbedSrc(embedCode);
  const title = extractAttr(embedCode, "title") ?? "Live stream";

  if (!src) {
    return (
      <div className="flex aspect-video items-center justify-center rounded-xl2 border border-dashed border-void-700 bg-void-900/60">
        <p className="text-sm text-signal-red">Embed code is invalid — no src URL found.</p>
      </div>
    );
  }

  return (
    <div className="relative aspect-video overflow-hidden rounded-xl2 border border-void-700 bg-black">
      <iframe
        title={title}
        src={src}
        className="h-full w-full"
        scrolling="no"
        allowFullScreen
        allow="encrypted-media; picture-in-picture; autoplay"
        frameBorder={0}
        referrerPolicy="strict-origin-when-cross-origin"
      />
    </div>
  );
}
