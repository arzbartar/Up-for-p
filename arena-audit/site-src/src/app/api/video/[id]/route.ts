import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

export const dynamic = "force-dynamic";

// /video/[id] → streams the Telegram-hosted clip under OUR domain, so Google
// treats it as arenalive.ir content (VideoObject contentUrl) instead of an
// off-site varzesh3 CDN link.
//
// This is a thin reverse proxy to the AWSL worker's /stream/video, which
// already implements HTTP Range seeking and chunk stitching. We forward the
// Range header and pass the 200/206 response back with its headers intact,
// adding long-lived immutable caching (the file_id set never changes for a
// given id — a re-upload creates a new id).
//
// /video/[id]                → HTML wrapper page (watch page for SEO)
// /video/[id]?raw=1          → raw stream passthrough (used by the player)

async function loadVideo(id: string) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("arena_live_videos")
    .select("id, slug, chunks_param")
    .eq("id", id)
    .maybeSingle();
  return data as { id: string; slug: string; chunks_param: string } | null;
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  try {
    // Accept both /api/video/<uuid> and /api/video/<uuid>/video.mp4 — the
    // suffixed form is emitted as VideoObject contentUrl so crawlers see a
    // media-looking URL; strip the suffix before validation.
    const { id: rawId } = await ctx.params;
    const id = rawId.replace(/\/video\.mp4$/i, "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("Not found", { status: 404 });

    const base = process.env.AWSL_BASE_URL;
    if (!base) return new NextResponse("Video hosting not configured", { status: 503 });

    const row = await loadVideo(id);
    if (!row) return new NextResponse("Not found", { status: 404 });

    const range = req.headers.get("range");
    const upstream = await fetch(
      `${base}/stream/video?chunks=${encodeURIComponent(row.chunks_param)}`,
      { headers: range ? { range } : undefined }
    );
    if (!upstream.ok && upstream.status !== 206) {
      return new NextResponse("Upstream error", { status: 502 });
    }

    const headers = new Headers();
    for (const h of ["content-type", "content-length", "content-range", "accept-ranges", "etag", "last-modified"]) {
      const v = upstream.headers.get(h);
      if (v) headers.set(h, v);
    }
    headers.set("Accept-Ranges", "bytes");
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
    // Guarantee a media content-type even if upstream omits it — crawlers
    // (and some players) rely on the header, not the URL extension.
    const ct = headers.get("content-type");
    if (!ct || /text\/html|octet-stream/i.test(ct)) headers.set("content-type", "video/mp4");

    return new NextResponse(upstream.body, { status: upstream.status, headers });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
