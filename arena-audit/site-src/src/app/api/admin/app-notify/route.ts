import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

/**
 * Admin panel → app notifications & update config.
 * GET    → { notifications, update }
 * POST   { title, body, url? }              → send a notification to all app users
 * PATCH  { latestVersion, versionName?, apkUrl?, releaseNotes?, forceUpdate? }
 * DELETE ?id= (notification)
 */

const postSchema = z.object({
  title: z.string().min(1).max(120),
  body: z.string().min(1).max(500),
  url: z.string().max(600).optional(),
});

const patchSchema = z.object({
  latestVersion: z.number().int().min(1).optional(),
  versionName: z.string().max(40).optional(),
  apkUrl: z.string().max(600).optional(),
  releaseNotes: z.string().max(1000).optional(),
  forceUpdate: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });
    const [notifs, cfg] = await Promise.all([
      supabase
        .from("arena_live_app_notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
        .from("arena_live_app_config")
        .select("*")
        .eq("id", 1)
        .maybeSingle(),
    ]);
    return NextResponse.json({ notifications: notifs.data ?? [], update: cfg.data ?? null });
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
    const parsed = postSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Title and body are required." }, { status: 400 });
    const { error } = await supabase.from("arena_live_app_notifications").insert({
      title: parsed.data.title,
      body: parsed.data.body,
      url: parsed.data.url || null,
    } as never);
    if (error) throw new Error("Could not send notification.");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });
    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Invalid data." }, { status: 400 });
    const p = parsed.data;
    const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (p.latestVersion !== undefined) update.latest_version = p.latestVersion;
    if (p.versionName !== undefined) update.version_name = p.versionName || null;
    if (p.apkUrl !== undefined) update.apk_url = p.apkUrl || null;
    if (p.releaseNotes !== undefined) update.release_notes = p.releaseNotes || null;
    if (p.forceUpdate !== undefined) update.force_update = p.forceUpdate;
    const { error } = await supabase
      .from("arena_live_app_config")
      .upsert({ id: 1, ...update } as never, { onConflict: "id" });
    if (error) throw new Error("Could not save update config.");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });
    const id = req.nextUrl.searchParams.get("id") || "";
    if (!id) return NextResponse.json({ error: "id required." }, { status: 400 });
    const { error } = await supabase.from("arena_live_app_notifications").delete().eq("id", id);
    if (error) throw new Error("Could not delete notification.");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
