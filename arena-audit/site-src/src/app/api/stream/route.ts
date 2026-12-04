import { NextRequest, NextResponse } from "next/server";
import { isForbiddenHost, rewritePlaylist, upstreamRefererFor, verifyStreamParams } from "@/lib/utils/streamProxy";

/**
 * HTTPS gateway for streams the browser can't load directly (http:// on an
 * https page = mixed content, or sources without CORS). Playlists are
 * rewritten so every child request comes back through here too; segments
 * are streamed straight through (never buffered in memory) and cached at
 * Cloudflare's edge, so 500 viewers on one match = ~1 upstream fetch per
 * segment, not 500.
 */

const UPSTREAM_TIMEOUT_MS = 15000;

function isPlaylist(url: string, contentType: string | null, firstBytes?: string) {
  if (contentType && /mpegurl|m3u/i.test(contentType)) return true;
  if (/\.m3u8?($|\?)/i.test(url)) return true;
  return !!firstBytes?.startsWith("#EXTM3U");
}

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const target = await verifyStreamParams(p.get("u") ?? "", p.get("e") ?? "", p.get("s") ?? "");
  if (!target) return new NextResponse("Invalid or expired stream link.", { status: 403 });

  let url: URL;
  try {
    url = new URL(target);
  } catch {
    return new NextResponse("Bad stream URL.", { status: 400 });
  }
  if (!/^https?:$/.test(url.protocol) || isForbiddenHost(url.hostname)) {
    return new NextResponse("Blocked host.", { status: 403 });
  }

  const looksLikePlaylist = /\.m3u8?($|\?)/i.test(url.pathname + url.search);
  // Browser UA for EVERYTHING (playlists AND segments) — the v3-eu build that
  // fixed wns.live used this: some IPTV origins (wns.live) reject or throttle
  // non-browser UAs on segments. STREAM_PROXY_UA still overrides if ever needed.
  const headers: Record<string, string> = {
    "User-Agent":
      process.env.STREAM_PROXY_UA ||
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
    Accept: "*/*",
  };
  const range = req.headers.get("range");
  if (range) headers.Range = range;
  // Referer-locked upstreams (liveland.af etc.) 403 without their own
  // site's referer — forge it server-side per REFERER_SOURCES config.
  const forgedReferer = upstreamRefererFor(url.toString());
  if (forgedReferer) headers.Referer = forgedReferer;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  // Optional relay: when the IPTV segment hosts block Cloudflare egress (403
  // from this Worker but direct fetches work elsewhere), set
  // STREAM_UPSTREAM_BASE to the Vercel proxy base (e.g.
  // https://arena-vercel-player.vercel.app). This Worker then fetches the
  // target THROUGH that relay — which reaches the origin — while the CF edge
  // cache below still collapses N viewers to ~1 relay request per segment.
  // The relay itself is HMAC-signed, so we ask it to sign for us via
  // /api/sign (its STREAM_PROXY_SECRET must be the same one this Worker uses
  // for its own links).
  const relayBase = (process.env.STREAM_UPSTREAM_BASE || "").replace(/\/+$/, "");
  let fetchUrl = url.toString();
  if (relayBase && /^https?:\/\//i.test(relayBase)) {
    const signingKey = process.env.STREAM_PROXY_SECRET || process.env.LIVE_SESSION_SECRET || "";
    // Sign locally with the shared secret (same HMAC scheme as the relay):
    // u = b64url(target), e = expiry, s = first 32 chars of b64url(HMAC-SHA256).
    try {
      const enc = new TextEncoder();
      const u = btoa(String.fromCharCode(...enc.encode(url.toString())))
        .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
      const e = String(Math.floor(Date.now() / 1000) + 6 * 60 * 60);
      const key = await crypto.subtle.importKey(
        "raw", enc.encode(signingKey), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
      );
      const sig = await crypto.subtle.sign("HMAC", key, enc.encode(`${u}.${e}`));
      const s = btoa(String.fromCharCode(...new Uint8Array(sig)))
        .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "").slice(0, 32);
      fetchUrl = `${relayBase}/api/stream?u=${u}&e=${e}&s=${s}`;
    } catch {
      // signing failure → fall back to direct fetch (may 403 at blocked hosts)
    }
  }

  let upstream: Response;
  try {
    upstream = await fetch(fetchUrl, {
      headers,
      redirect: "follow",
      signal: controller.signal,
      // Cloudflare edge cache: playlists change every few seconds, segments never do.
      cf: looksLikePlaylist ? { cacheTtl: 4, cacheEverything: true } : { cacheTtl: 120, cacheEverything: true },
    } as RequestInit & { cf?: Record<string, unknown> });
  } catch {
    clearTimeout(timer);
    return new NextResponse("Upstream unreachable.", { status: 502 });
  }
  clearTimeout(timer);

  if (!upstream.ok && upstream.status !== 206) {
    return new NextResponse(`Upstream error ${upstream.status}`, { status: 502 });
  }

  let finalUrl = upstream.url || ""; // after redirects (empty on some runtimes)
  if (!finalUrl) {
    // Some runtimes don't populate Response.url after redirect:follow. The
    // playlist's RELATIVE segment paths (/hlsr/...) resolve against the
    // REDIRECT target's host (a different server than the portal!) — so do a
    // cheap no-body preflight with redirect:manual to capture that Location.
    try {
      const pre = await fetch(url.toString(), {
        method: "GET",
        headers,
        redirect: "manual",
        signal: controller.signal,
      });
      if (pre.status >= 300 && pre.status < 400) {
        const loc = pre.headers.get("location");
        if (loc) finalUrl = new URL(loc, url.toString()).toString();
      }
      try { await pre.body?.cancel(); } catch {}
    } catch {
      /* preflight is best-effort; fall back to the original URL */
    }
  }
  finalUrl = finalUrl || url.toString();
  const contentType = upstream.headers.get("content-type");

  if (looksLikePlaylist || isPlaylist(finalUrl, contentType)) {
    const text = await upstream.text();
    if (!text.trimStart().startsWith("#EXTM3U")) {
      return new NextResponse("Not a valid playlist.", { status: 502 });
    }
    // If the origin serves proper CORS headers, DON'T rewrite children into
    // proxy URLs: the player fetches them straight from the source and our
    // server carries only the tiny master playlist. Without CORS, children
    // MUST be rewritten (hls.js can't reach the origin directly).
    const upstreamCors = !!(upstream.headers.get("access-control-allow-origin") || "");
    const childBase = upstreamCors
      ? finalUrl
      : relayBase ? url.toString() : finalUrl;
    const body = upstreamCors ? text : await rewritePlaylist(text, childBase);
    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.apple.mpegurl",
        "Cache-Control": "no-store",
        "Access-Control-Allow-Origin": "*",
        "X-Upstream-Cors": upstreamCors ? "1" : "0", // diagnostics
        "X-Upstream-Base": new URL(finalUrl).host, // diagnostics
      },
    });
  }

  // Segment / key / init file: pipe it through untouched.
  const out = new Headers();
  for (const h of ["content-type", "content-length", "content-range", "accept-ranges"]) {
    const v = upstream.headers.get(h);
    if (v) out.set(h, v);
  }
  if (!out.has("content-type")) out.set("content-type", "video/mp2t");
  out.set("Cache-Control", "public, max-age=120");
  out.set("Access-Control-Allow-Origin", "*");
  return new NextResponse(upstream.body, { status: upstream.status, headers: out });
}
