import "server-only";
import { parsePlaylistRef, resolvePlaylistChannel } from "@/lib/utils/iptvPlaylist";

/**
 * Turns any stream URL into something the browser can actually play on an
 * HTTPS page. http:// sources (and https sources without CORS) are routed
 * through our own /api/stream endpoint; clean https sources stay direct so
 * they cost us nothing.
 *
 * Every proxied URL is HMAC-signed with an expiry, so /api/stream is NOT an
 * open proxy: it only fetches URLs this server handed out itself.
 */

const TTL_SECONDS = 6 * 60 * 60; // a signed link stays valid for 6 hours

function secret(): string {
  const s = process.env.STREAM_PROXY_SECRET || process.env.LIVE_SESSION_SECRET;
  if (!s || s.startsWith("REPLACE_WITH")) throw new Error("STREAM_PROXY_SECRET is not configured.");
  return s;
}

function b64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeUrlParam(param: string): string {
  const padded = param.replace(/-/g, "+").replace(/_/g, "/").padEnd(param.length + ((4 - (param.length % 4)) % 4), "=");
  return new TextDecoder().decode(Uint8Array.from(atob(padded), (c) => c.charCodeAt(0)));
}

let keyPromise: Promise<CryptoKey> | null = null;
function key(): Promise<CryptoKey> {
  keyPromise ??= crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return keyPromise;
}

async function hmac(data: string): Promise<string> {
  const sig = await crypto.subtle.sign("HMAC", await key(), new TextEncoder().encode(data));
  return b64url(new Uint8Array(sig)).slice(0, 32);
}

export async function signStreamUrl(url: string, opts?: { upstream?: boolean }): Promise<string> {
  // Bucket the expiry to the top of the current hour (+TTL) instead of
  // now+TTL. Otherwise every page render produces a DIFFERENT signed URL
  // (different `e` → different HMAC), which fragments the Cloudflare edge
  // cache: each viewer's segment/chunklist requests were cache misses, so N
  // viewers = N × upstream fetches = Worker CPU exhaustion (Error 1102) on
  // busy live channels (persiana-sports/liveland). Hourly buckets mean all
  // viewers share one URL per hour → the edge cache actually collapses load.
  // Validity is still ≥ 6h (one hour of "waste" at most), no security change.
  const HOUR = 3600;
  const exp = (Math.floor(Date.now() / 1000 / HOUR) + 1) * HOUR + TTL_SECONDS;
  const u = b64url(new TextEncoder().encode(url));
  const s = await hmac(`${u}.${exp}`);
  // Raw-TS IPTV streams must NOT be piped through the Cloudflare site worker
  // (long-lived byte streams + CF egress is blocked by many IPTV hosts).
  // Route them through the Vercel (AWS-egress) gateway instead — same HMAC
  // scheme, STREAM_PROXY_SECRET shared between both deployments.
  const base = opts?.upstream ? process.env.STREAM_UPSTREAM_BASE : undefined;
  if (base) return `${base.replace(/\/$/, "")}/api/stream?u=${u}&e=${exp}&s=${s}`;
  return `/api/stream?u=${u}&e=${exp}&s=${s}`;
}

/** True for Xtream-style raw-TS channel links: http://host[:port]/user/pass/<numeric-id> (no extension, no /live/). */
export function isRawXtreamTs(url: string): boolean {
  try {
    const u = new URL(url);
    const parts = u.pathname.split("/").filter(Boolean);
    return (
      u.protocol === "http:" &&
      parts.length === 3 &&
      /^\d+$/.test(parts[2]) &&
      !u.pathname.includes("/live/") &&
      !/\.[a-z0-9]+$/i.test(parts[2])
    );
  } catch {
    return false;
  }
}

export async function verifyStreamParams(u: string, e: string, s: string): Promise<string | null> {
  const exp = Number(e);
  if (!u || !s || !Number.isFinite(exp) || exp < Date.now() / 1000) return null;
  const expected = await hmac(`${u}.${exp}`);
  if (expected.length !== s.length) return null;
  let diff = 0;
  for (let i = 0; i < s.length; i++) diff |= expected.charCodeAt(i) ^ s.charCodeAt(i);
  return diff === 0 ? decodeUrlParam(u) : null;
}

/** Hosts we never fetch, so the proxy can't be pointed at internal stuff. */
export function isForbiddenHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".internal") || h.endsWith(".local")) return true;
  if (/^(127\.|10\.|0\.|169\.254\.|192\.168\.)/.test(h)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return true;
  if (h === "::1" || h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80")) return true;
  return false;
}

/**
 * What the API should hand the player. Set STREAM_PROXY_ALL=true to also
 * proxy https sources (fixes CORS / Referer-locked streams, costs more
 * Worker requests).
 */
export async function toPlayableUrl(url: string | null | undefined): Promise<string | null> {
  if (!url) return null;
  const trimmed = url.trim();

  // IPTV playlist reference: "<playlist-url> | <channel name>" — resolve the
  // channel's CURRENT stream URL at playback time (copied single-channel
  // links from master playlists die quickly; the playlist stays alive).
  const ref = parsePlaylistRef(trimmed);
  if (ref) {
    const resolved = await resolvePlaylistChannel(trimmed);
    if (!resolved.url) {
      throw new Error(resolved.error ?? "Playlist channel could not be resolved.");
    }
    // Raw-TS Xtream links go through the Vercel AWS-egress gateway (mpegts.js
    // on the Vercel player page); HLS links keep the normal site proxy.
    if (isRawXtreamTs(resolved.url) && process.env.STREAM_UPSTREAM_BASE) {
      return signStreamUrl(resolved.url, { upstream: true });
    }
    return signStreamUrl(normalizeXtreamHls(resolved.url));
  }

  // Direct raw-TS link pasted in a channel field (e.g. panel "iptv" source).
  if (isRawXtreamTs(trimmed) && process.env.STREAM_UPSTREAM_BASE) {
    return signStreamUrl(trimmed, { upstream: true });
  }

  const proxyAll = process.env.STREAM_PROXY_ALL === "true";
  const looksHls = /\.m3u8?($|\?)/i.test(trimmed.split("?")[0] || trimmed);
  // Decide per-source: https sources with proper CORS headers (wns.live and
  // most CDNs) load DIRECTLY in hls.js — zero load on our server. Only
  // sources WITHOUT Access-Control-Allow-Origin (persiana-sports/liveland)
  // need the proxy. The check is one cheap server-side header probe per
  // URL, cached for an hour.
  if (trimmed.startsWith("http://") || (proxyAll && trimmed.startsWith("https://"))) {
    // Many IPTV/CDN upstreams (e.g. streamoras) error out for requests from
    // CLOUDFLARE egress IPs (nginx 500/520) while serving everyone else fine.
    // When the Vercel AWS-egress gateway is configured, route http sources
    // through it instead of our own CF worker.
    if (process.env.STREAM_UPSTREAM_BASE) {
      return signStreamUrl(normalizeXtreamHls(trimmed), { upstream: true });
    }
    return signStreamUrl(normalizeXtreamHls(trimmed));
  }
  if (looksHls && trimmed.startsWith("https://")) {
    if (await needsProxy(trimmed)) return signStreamUrl(normalizeXtreamHls(trimmed));
  }
  return trimmed;
}

// One-hour cache of "does this https origin lack CORS" per origin+path prefix.
const corsCache = new Map<string, { result: boolean; at: number }>();
const CORS_CACHE_TTL = 60 * 60 * 1000;

async function needsProxy(playlistUrl: string): Promise<boolean> {
  const key = new URL(playlistUrl).origin;
  const hit = corsCache.get(key);
  if (hit && Date.now() - hit.at < CORS_CACHE_TTL) return hit.result;
  let result = true; // default: proxy (safe fallback)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(playlistUrl, {
      method: "HEAD",
      signal: controller.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
        Origin: "https://arenalive.ir",
      },
    });
    clearTimeout(timer);
    const acao = res.headers.get("access-control-allow-origin");
    // Wildcard or our exact origin → the browser can load it directly.
    result = !(acao === "*" || acao === "https://arenalive.ir");
  } catch {
    // unreachable from server — let the player try directly anyway
    result = false;
  }
  corsCache.set(key, { result, at: Date.now() });
  return result;
}

/**
 * Xtream-style m3u_plus playlists list live channels as
 * `http://host:port/<user>/<pass>/<id>` with NO extension. Fetching that URL
 * 302-redirects to a RAW MPEG-TS byte stream (video/mp2t) — useless for
 * hls.js, which needs a playlist. The same panel serves a real HLS playlist
 * at `/live/<user>/<pass>/<id>.m3u8` (it 302s to a token'd media playlist).
 * Detect that shape and rewrite so the player gets HLS. Already-correct
 * URLs (anything with an extension or /live/ path) pass through untouched.
 */
export function normalizeXtreamHls(url: string): string {
  try {
    const u = new URL(url);
    const parts = u.pathname.split("/").filter(Boolean);
    // exactly [user, pass, numeric-id] and no extension on the id
    if (
      parts.length === 3 &&
      /^\d+$/.test(parts[2]) &&
      !u.pathname.includes("/live/")
    ) {
      u.pathname = `/live/${parts[0]}/${parts[1]}/${parts[2]}.m3u8`;
      return u.toString();
    }
  } catch {
    /* not a URL — leave as-is */
  }
  return url;
}

/**
 * Rewrites every URL inside an .m3u8 (variant playlists, segments, keys,
 * init segments, audio/subtitle renditions) to a signed proxy URL, resolved
 * against the playlist's FINAL url (after redirects), so relative paths work.
 */
export async function rewritePlaylist(text: string, baseUrl: string): Promise<string> {
  const lines = text.split(/\r?\n/);
  const out: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      out.push(line);
    } else if (trimmed.startsWith("#")) {
      // #EXT-X-KEY, #EXT-X-MAP, #EXT-X-MEDIA, #EXT-X-I-FRAME-STREAM-INF ... URI="..."
      const m = trimmed.match(/URI="([^"]+)"/);
      if (m && !m[1].startsWith("data:") && !m[1].startsWith("skd:")) {
        const abs = new URL(m[1], baseUrl).toString();
        out.push(trimmed.replace(m[0], `URI="${await signStreamUrl(abs)}"`));
      } else {
        out.push(line);
      }
    } else {
      const abs = new URL(trimmed, baseUrl).toString();
      out.push(await signStreamUrl(abs));
    }
  }
  return out.join("\n");
}

/**
 * Referer-locked sources: some hosts (liveland.af) 403 any request whose
 * Referer isn't their own site. The proxy fetches server-side, so it must
 * forge the referer. Configure via REFERER_SOURCES env:
 *   "stream1.liveland.af=https://liveland.af/,stream2.liveland.af=https://liveland.af/"
 * (comma-separated host=referer pairs; longest host match wins).
 */
export function upstreamRefererFor(url: string): string | null {
  const raw = process.env.REFERER_SOURCES || "";
  if (!raw) return null;
  let host = "";
  try { host = new URL(url).hostname.toLowerCase(); } catch { return null; }
  let best: { host: string; ref: string } | null = null;
  for (const pair of raw.split(",")) {
    const idx = pair.indexOf("=");
    if (idx < 1) continue;
    const h = pair.slice(0, idx).trim().toLowerCase();
    const ref = pair.slice(idx + 1).trim();
    if (!h || !ref) continue;
    if (host === h || host.endsWith("." + h)) {
      if (!best || h.length > best.host.length) best = { host: h, ref };
    }
  }
  return best?.ref ?? null;
}