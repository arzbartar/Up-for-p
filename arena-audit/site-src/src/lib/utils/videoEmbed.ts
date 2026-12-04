export type VideoEmbed =
  | { kind: "youtube"; embedUrl: string }
  | { kind: "vimeo"; embedUrl: string }
  | { kind: "file"; url: string };

/**
 * Turns a pasted link (the admin's own highlight-reel URL — never an
 * upload) into something we can render. Covers the link shapes people
 * actually paste: youtube.com/watch?v=, youtu.be/, shorts/, vimeo.com/,
 * player.vimeo.com/, and a direct .mp4/.webm/.ogg file as a fallback.
 */
export function parseVideoUrl(raw: string): VideoEmbed | null {
  const url = raw.trim();
  if (!url) return null;

  // Our own Telegram-hosted clip. The admin copies `/video/<uuid>` straight
  // out of the Video Bot panel (a RELATIVE path), so this MUST be parsed
  // before `new URL()`, which throws on relative input. The player must load
  // the stream endpoint `/api/video/<uuid>` — NOT `/video/<uuid>?raw=1`,
  // which resolves to the watch-page HTML and leaves the player black.
  const own = url.replace(/^https?:\/\/(www\.)?arenalive\.ir/i, "");
  const ownMatch = own.match(/^\/video\/([0-9a-f-]{36})\/?(?:\?[^#]*)?$/i);
  if (ownMatch) return { kind: "file", url: `/api/video/${ownMatch[1]}` };

  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");

    if (host === "youtube.com" || host === "m.youtube.com") {
      const id = u.pathname.startsWith("/shorts/") ? u.pathname.split("/")[2] : u.searchParams.get("v");
      if (id) return { kind: "youtube", embedUrl: `https://www.youtube-nocookie.com/embed/${id}` };
    }
    if (host === "youtu.be") {
      const id = u.pathname.slice(1);
      if (id) return { kind: "youtube", embedUrl: `https://www.youtube-nocookie.com/embed/${id}` };
    }
    if (host === "vimeo.com") {
      const id = u.pathname.split("/").filter(Boolean).pop();
      if (id) return { kind: "vimeo", embedUrl: `https://player.vimeo.com/video/${id}` };
    }
    if (host === "player.vimeo.com") {
      return { kind: "vimeo", embedUrl: url };
    }
    if (/\.(mp4|webm|ogg)$/i.test(u.pathname)) {
      return { kind: "file", url };
    }
  } catch {
    return null;
  }
  return null;
}
