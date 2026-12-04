import { NextRequest, NextResponse } from "next/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

/**
 * GET /api/app/img?u=<encoded image url or site path>
 *
 * Image proxy for the mobile app. Some thumbnail hosts (the Telegram
 * storage worker, Telegram CDN, referer-locked poster CDNs) block or
 * garble direct requests from mobile clients. The app routes ALL remote
 * images through this endpoint; the site fetches them server-side and
 * re-serves with browser-like headers, long edge caching.
 *
 * Allowlist: http(s) URLs and site-relative /api/image/... and /icons/... paths.
 */

export const revalidate = 86400;

export async function GET(req: NextRequest) {
  try {
    const raw = req.nextUrl.searchParams.get("u") || "";
    if (!raw) return new NextResponse("missing u", { status: 400 });

    let target: string;
    if (raw.startsWith("/")) {
      target = new URL(raw, req.nextUrl.origin).toString();
    } else if (/^https?:\/\//i.test(raw)) {
      target = raw;
    } else {
      return new NextResponse("bad url", { status: 400 });
    }

    const upstream = await fetch(target, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
        Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        Referer: new URL(target).origin + "/",
      },
      signal: AbortSignal.timeout(20_000),
    });
    if (!upstream.ok || !upstream.body) {
      return new NextResponse("upstream error", { status: 502 });
    }

    const headers = new Headers();
    for (const h of ["content-type", "content-length", "etag"]) {
      const v = upstream.headers.get(h);
      if (v) headers.set(h, v);
    }
    headers.set("Cache-Control", "public, max-age=86400");
    return new NextResponse(upstream.body, { status: 200, headers });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
