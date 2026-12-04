import { NextRequest, NextResponse } from "next/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

// GET /api/image/<file_id> → stream a Telegram-hosted photo from OUR
// domain (thumbnails & editorial images). Thin proxy to the storage
// worker's /file/<file_id> endpoint. Photos are immutable for a given
// file_id → cacheable for a year at the edge.

export const revalidate = 86400;

const FILE_ID_RE = /^[A-Za-z0-9_-]{20,300}$/;

export async function GET(req: NextRequest, ctx: { params: Promise<{ fileId: string }> }) {
  try {
    const { fileId } = await ctx.params;
    if (!FILE_ID_RE.test(fileId)) return new NextResponse("Not found", { status: 404 });

    const base = process.env.AWSL_BASE_URL;
    if (!base) return new NextResponse("Image hosting not configured", { status: 503 });

    const upstream = await fetch(`${base}/file/${encodeURIComponent(fileId)}?mime_type=image/jpeg`, {
      headers: req.headers.get("if-none-match") ? { "if-none-match": req.headers.get("if-none-match")! } : undefined,
    });
    if (!upstream.ok && upstream.status !== 304) {
      return new NextResponse("Upstream error", { status: 502 });
    }

    const headers = new Headers();
    for (const h of ["content-type", "content-length", "etag"]) {
      const v = upstream.headers.get(h);
      if (v) headers.set(h, v);
    }
    if (!headers.has("content-type")) headers.set("content-type", "image/jpeg");
    headers.set("Cache-Control", "public, max-age=31536000, immutable");

    if (upstream.status === 304) return new NextResponse(null, { status: 304, headers });
    return new NextResponse(upstream.body, { status: 200, headers });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
