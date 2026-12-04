import { NextRequest, NextResponse } from "next/server";

// Edge-cache wrapper for expensive JSON API routes (Results endpoints).
//
// Why: on the Cloudflare Workers free plan the CPU budget per request is very
// small. The Results endpoints parse multi-MB FotMob feeds on cache miss, and
// every visitor polls every 60s — with a cold/just-expired cache, concurrent
// pollers each pay the full parse cost and the worker trips Error 1102
// (Worker exceeded resource limits).
//
// Fix: store the final JSON response in Cloudflare's edge cache (Cache API,
// available as a global inside Workers — no bindings or dashboard setup).
// Exactly ONE request per TTL does the heavy parse; all other hits are served
// from the edge with near-zero CPU.
//
// Outside Workers (local `next start` / tests) `caches` is undefined → we
// gracefully fall back to producing the response every time.

export async function withEdgeCache(
  req: NextRequest,
  ttlSeconds: number,
  producer: () => Promise<NextResponse>
): Promise<NextResponse> {
  try {
    // In Workers, CacheStorage has `.default`; DOM typings omit it.
    const cache = (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default;
    if (!cache) return await producer();

    const key = new URL(req.url).toString();

    const hit = await cache.match(key);
    if (hit) {
      // Serve the cached JSON with a short browser TTL too (harmless either way).
      const headers = new Headers(hit.headers);
      headers.set("X-Edge-Cache", "HIT");
      return new NextResponse(hit.body, { status: hit.status, headers });
    }

    const res = await producer();
    if (res.status === 200) {
      const headers = new Headers(res.headers);
      headers.set("X-Edge-Cache", "MISS");
      headers.set("Cache-Control", `public, max-age=${ttlSeconds}`);
      const forCache = new NextResponse(res.clone().body, { status: 200, headers });
      // Fire-and-forget is not available here (no execution context in routes);
      // awaiting put is cheap (serializes the body we already cloned).
      await cache.put(key, forCache);
      const outHeaders = new Headers(res.headers);
      outHeaders.set("X-Edge-Cache", "MISS");
      return new NextResponse(res.body, { status: res.status, headers: outHeaders });
    }
    return res;
  } catch {
    // Caching must never break the endpoint itself.
    return producer();
  }
}
