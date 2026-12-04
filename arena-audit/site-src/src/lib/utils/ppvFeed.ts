/**
 * PPV.st feed adapter (replaces streamed.pk — shut down Oct 27, 2026).
 *
 * Public API (no auth): https://api.ppv.st/api/streams
 * Shape: { streams: [ { category: "Football", streams: [...] }, ... ] }
 * Each event: { id, name: "A vs. B", tag: league, poster (absolute URL),
 *   uri_name, starts_at (epoch seconds), ends_at, source_tag, iframe,
 *   substreams: [{ id, name, tag, uri_name, source_tag, iframe, ... }] }
 *
 * Embeds are pre-built iframes (no X-Frame-Options — verified iframeable).
 */

export const PPV_BASE = "https://api.ppv.st";
export const PPV_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36";

export interface PpvEvent {
  id: number;
  name: string;
  tag?: string;
  source_tag?: string;
  poster?: string | null;
  uri_name: string;
  starts_at: number; // epoch seconds
  ends_at?: number;
  always_live?: number;
  category_name?: string;
  iframe?: string | null;
  substreams?: PpvEvent[];
}

export interface PpvCategory {
  category: string;
  streams: PpvEvent[];
}

/** Parse "Home vs. Away" (also tolerates " vs " / " - "). */
export function parseTeams(name: string): { home: string; away: string } | null {
  const m = (name || "").match(/^(.+?)\s+(?:vs\.?|—|–)\s+(.+)$/i);
  if (!m) return null;
  return { home: m[1].trim(), away: m[2].trim() };
}

/**
 * Load the ppv.st feed. Robust: some clients (CF egress included) receive a
 * TRUNCATED response (~16KB cut mid-JSON — verified Oct 28) while others get
 * the full ~112KB. Strategy: try direct with retries; validate JSON shape;
 * on failure fall back to the allorigins CF proxy which receives the full
 * body. Throws only if every path fails.
 */
async function fetchJson(url: string, timeoutMs = 20000): Promise<unknown> {
  const res = await fetch(url, {
    headers: { "User-Agent": PPV_UA, Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`ppv.st ${res.status}`);
  const text = await res.text();
  return JSON.parse(text); // throws on truncation
}

function isPpvFeed(v: unknown): v is { streams?: PpvCategory[] } {
  return !!v && typeof v === "object" && Array.isArray((v as { streams?: unknown }).streams);
}

/**
 * Sign a URL through the Vercel relay (arena-vercel-player.vercel.app) with
 * the shared HMAC scheme — same as signStreamUrl but self-contained here so
 * the feed loader can fetch ppv.st from NON-CF egress.
 */
async function relayFetch(url: string, timeoutMs: number): Promise<unknown> {
  const secret = process.env.STREAM_PROXY_SECRET || process.env.LIVE_SESSION_SECRET || "";
  const base = (process.env.STREAM_UPSTREAM_BASE || "https://arena-vercel-player.vercel.app").replace(/\/+$/, "");
  if (!secret) throw new Error("no relay secret");
  const enc = new TextEncoder();
  const u = btoa(String.fromCharCode(...enc.encode(url))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const e = String(Math.floor(Date.now() / 1000) + 3600);
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`${u}.${e}`));
  const s2 = btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const res = await fetch(`${base}/api/stream?u=${u}&e=${e}&s=${s2.slice(0, 32)}`, {
    headers: { "User-Agent": PPV_UA, Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`relay ${res.status}`);
  const text = await res.text();
  return JSON.parse(text);
}

export async function loadPpvFeed(): Promise<PpvCategory[]> {
  const direct = `${PPV_BASE}/api/streams`;
  // ppv.st differentiates by egress IP: CF Workers/Pages receive a VALID-JSON
  // but EMPTY streams array (bot-walled), while generic IPs get the full
  // ~112KB feed (verified Oct 28). Strategy: 2 direct attempts (work from
  // some regions), then via the Vercel relay (AWS egress) which gets the
  // full feed. Valid = parses AND streams non-empty.
  const attempts: Array<{ viaRelay: boolean }> = [
    { viaRelay: false },
    { viaRelay: false },
    { viaRelay: true },
    { viaRelay: true },
  ];
  let lastErr: unknown = null;
  for (const a of attempts) {
    try {
      const data = a.viaRelay ? await relayFetch(direct, 25000) : await fetchJson(direct, 20000);
      if (isPpvFeed(data) && (data.streams ?? []).length > 0) return data.streams ?? [];
      lastErr = new Error("ppv feed: empty/unexpected shape");
    } catch (e) {
      lastErr = e;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw lastErr instanceof Error ? lastErr : new Error("ppv feed: all fetches failed");
}

/** Flat football events with a parseable "A vs. B" name. */
export function footballEvents(feed: PpvCategory[]): PpvEvent[] {
  const cats = feed.filter((c) => (c.category || "").toLowerCase() === "football");
  const out: PpvEvent[] = [];
  for (const c of cats) {
    for (const s of c.streams ?? []) {
      if (parseTeams(s.name)) out.push(s);
    }
  }
  return out;
}

/** All embed iframes for an event (main first, then substreams). */
export function eventEmbeds(ev: PpvEvent): string[] {
  const urls: string[] = [];
  if (ev.iframe) urls.push(ev.iframe);
  for (const sub of ev.substreams ?? []) {
    if (sub.iframe && !urls.includes(sub.iframe)) urls.push(sub.iframe);
  }
  return urls;
}

export function normalizePpvPoster(p?: string | null): string | null {
  if (!p) return null;
  return p.startsWith("http") ? p : `https://static.ppvservices.st${p}`;
}
