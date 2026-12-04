import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// "Receive & upload" admin flow (video hosting on Telegram via the AWSL
// worker) — CPU-SAFE VERSION.
//
// The heavy work (fetching the source URL, splitting into <20MB parts,
// multipart-uploading each part) now happens in the STORAGE worker's new
// POST /api/upload/url endpoint — that is what crashed the site worker
// with Cloudflare error 1102 on back-to-back uploads. From here we send
// one tiny JSON request and get back the chunk descriptor, which we store
// in Supabase. Playback stays on our domain via /api/video/[id] →
// /stream/video (Range support), so Google indexes it as arenalive.ir.

const bodySchema = z.object({
  url: z.string().url(),
  label: z.string().max(120).optional(),
});

// GET /api/admin/videos?q=…&limit=&offset= — searchable archive of hosted
// clips (search slug + label) so old uploads can be found and edited.
export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
    const limit = Math.min(Number(req.nextUrl.searchParams.get("limit")) || 50, 200);
    const offset = Math.max(Number(req.nextUrl.searchParams.get("offset")) || 0, 0);

    let query = supabase
      .from("arena_live_videos")
      .select("id, slug, label, source_url, total_size, parts, created_at", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1);
    if (q) query = query.or(`slug.ilike.%${q}%,label.ilike.%${q}%`);

    const { data, count, error } = await query;
    if (error) throw new Error("Could not list videos.");

    type Row = {
      id: string; slug: string; label: string | null; source_url: string | null;
      total_size: number; parts: number; created_at: string;
    };
    return NextResponse.json({
      videos: ((data ?? []) as Row[]).map((v) => ({
        id: v.id,
        slug: v.slug,
        label: v.label,
        sourceUrl: v.source_url,
        totalSize: v.total_size,
        parts: v.parts,
        createdAt: v.created_at,
        playbackUrl: `/video/${v.id}`,
      })),
      total: count ?? 0,
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

const patchSchema = z.object({
  id: z.string().uuid(),
  label: z.string().max(120).nullable().optional(),
  slug: z.string().max(80).optional(),
});

// PATCH — rename label / slug of an existing clip.
export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Invalid input." }, { status: 400 });

    const update: Record<string, string | null> = {};
    if (parsed.data.label !== undefined) update.label = parsed.data.label;
    if (parsed.data.slug !== undefined) update.slug = parsed.data.slug;
    if (Object.keys(update).length === 0) return NextResponse.json({ error: "Nothing to update." }, { status: 400 });

    const { error } = await supabase
      .from("arena_live_videos")
      .update(update as never)
      .eq("id", parsed.data.id);
    if (error) throw new Error("Could not update video.");

    return NextResponse.json({ ok: true });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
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
    const { url, label } = parsed.data;

    // SSRF guard: only http(s).
    const target = new URL(url);
    if (!/^https?:$/.test(target.protocol)) {
      return NextResponse.json({ error: "Only http(s) URLs are supported." }, { status: 400 });
    }

    // Delegate to the storage worker (it does the fetching + chunking).
    const up = await fetch(`${process.env.AWSL_BASE_URL}/api/upload/url`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Api-Token": process.env.AWSL_API_TOKEN! },
      body: JSON.stringify({ url, media_type: "document" }),
      signal: AbortSignal.timeout(120_000),
    });
    const raw = await up.text();
    let data: { success?: boolean; chunk_param?: string; total_size?: number; parts?: number; files?: { file_id: string }[]; error?: string };
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error(`AWSL worker returned non-JSON (HTTP ${up.status}): ${raw.slice(0, 120)}`);
    }
    if (!data.success || !data.chunk_param) throw new Error(data.error || "AWSL upload failed");

    const chunksParam = data.chunk_param;
    const totalSize = data.total_size ?? 0;

    // Persist: a new arena_live_videos row owns the chunk descriptor.
    const slug = `v_${Date.now().toString(36)}`;
    const { data: row, error } = await supabase
      .from("arena_live_videos")
      .insert({
        slug,
        label: label || null,
        source_url: url,
        chunks_param: chunksParam,
        total_size: totalSize,
        parts: data.parts ?? 1,
        content_type: "video/mp4",
      } as never)
      .select("id, slug")
      .single();
    if (error) throw new Error("Could not save video record.");

    const id = (row as { id: string; slug: string }).id;
    return NextResponse.json({
      ok: true,
      id,
      slug,
      parts: data.parts ?? 1,
      totalSize,
      playbackUrl: `/video/${id}`,
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
