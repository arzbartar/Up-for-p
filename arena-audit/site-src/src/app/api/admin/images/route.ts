import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Image hosting on Telegram (thumbnails, editorial images) — same pattern
// as the video flow but photo-sized: the storage worker downloads the
// source image and sendPhoto's it to the channel; we store the file_id in
// arena_live_fd_cache under `tg_photo:{hash}` and serve it from our domain
// via /api/image/[key] (proxy to the worker's /file/[file_id]), cached
// immutable at the edge.
//
// Request:  POST { url, label? }
// Response: { ok, key, imageUrl: "/api/image/<key>" }

const bodySchema = z.object({
  url: z.string().url(),
});

async function hashUrl(url: string): Promise<string> {
  const data = new TextEncoder().encode(url);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });
    if (!process.env.AWSL_BASE_URL || !process.env.AWSL_API_TOKEN) {
      return NextResponse.json({ error: "AWSL not configured (AWSL_BASE_URL / AWSL_API_TOKEN)." }, { status: 503 });
    }

    const parsed = bodySchema.safeParse(await req.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid input." }, { status: 400 });
    const { url } = parsed.data;

    const target = new URL(url);
    if (!/^https?:$/.test(target.protocol)) {
      return NextResponse.json({ error: "Only http(s) URLs are supported." }, { status: 400 });
    }

    const key = `tg_photo:${await hashUrl(url)}`;

    // Already hosted? Return the existing /api/image link (idempotent).
    const { data: cachedRow } = await supabase
      .from("arena_live_fd_cache")
      .select("payload")
      .eq("cache_key", key)
      .maybeSingle();
    if (cachedRow) {
      const fileId = (cachedRow as { payload: { file_id?: string } }).payload?.file_id;
      if (fileId) {
        return NextResponse.json({ ok: true, key, fileId, imageUrl: `/api/image/${fileId}`, cached: true });
      }
    }

    // Delegate download+upload to the storage worker (keeps our CPU at ~0).
    const up = await fetch(`${process.env.AWSL_BASE_URL}/api/upload/url`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Api-Token": process.env.AWSL_API_TOKEN! },
      body: JSON.stringify({ url, media_type: "photo" }),
      signal: AbortSignal.timeout(60_000),
    });
    const raw = await up.text();
    let data: { success?: boolean; files?: { file_id: string }[]; error?: string };
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error(`AWSL worker returned non-JSON (HTTP ${up.status}): ${raw.slice(0, 120)}`);
    }
    if (!data.success || !data.files?.[0]) throw new Error(data.error || "AWSL photo upload failed");

    const fileId = data.files[0].file_id;

    await supabase.from("arena_live_fd_cache").upsert(
      {
        cache_key: key,
        payload: { file_id: fileId },
        fetched_at: new Date().toISOString(),
      } as never,
      { onConflict: "cache_key" }
    );

    return NextResponse.json({ ok: true, key, fileId, imageUrl: `/api/image/${fileId}`, cached: false });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
