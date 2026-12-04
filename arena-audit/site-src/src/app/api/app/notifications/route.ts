import { NextRequest, NextResponse } from "next/server";
import { verifySession } from "@/lib/utils/session";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

/**
 * GET /api/app/notifications (Bearer)
 * Returns notifications created after the caller's last poll that the user
 * hasn't read yet, plus the app-update config. The app shows each returned
 * notification as a local notification and reports them as seen.
 *
 * POST { ids: [...] } → mark those notifications as read by this user.
 */

export async function GET(req: NextRequest) {
  try {
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });
    const auth = req.headers.get("authorization") || "";
    const session = auth.startsWith("Bearer ") ? await verifySession(auth.slice(7)) : null;
    if (!session || session.expiresAt < Date.now()) {
      return NextResponse.json({ error: "Sign-in required." }, { status: 401 });
    }

    const { data: notifs } = await supabase
      .from("arena_live_app_notifications")
      .select("id, title, body, url, created_at")
      .order("created_at", { ascending: false })
      .limit(20);

    const { data: reads } = await supabase
      .from("arena_live_app_notif_reads")
      .select("notification_id")
      .eq("user_id", session.userId);
    const readIds = new Set(((reads ?? []) as { notification_id: string }[]).map((r) => r.notification_id));

    const fresh = ((notifs ?? []) as { id: string; title: string; body: string; url: string | null; created_at: string }[])
      .filter((n) => !readIds.has(n.id));

    const { data: cfg } = await supabase
      .from("arena_live_app_config")
      .select("latest_version, version_name, apk_url, release_notes, force_update")
      .eq("id", 1)
      .maybeSingle();

    // Remote-config: point the app at the second CF worker (app worker) when
    // it's live. The app falls back to this origin automatically if the
    // worker doesn't answer — so flipping/removing this field is safe.
    const workerBase = (process.env.APP_WORKER_URL || "").replace(/\/+$/, "");

    return NextResponse.json({
      notifications: fresh,
      update: { ...(cfg ?? {}), app_worker_base: workerBase || null },
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });
    const auth = req.headers.get("authorization") || "";
    const session = auth.startsWith("Bearer ") ? await verifySession(auth.slice(7)) : null;
    if (!session || session.expiresAt < Date.now()) {
      return NextResponse.json({ error: "Sign-in required." }, { status: 401 });
    }
    const body = (await req.json().catch(() => null)) as { ids?: string[] } | null;
    const ids = (body?.ids ?? []).slice(0, 50);
    if (ids.length > 0) {
      await supabase
        .from("arena_live_app_notif_reads")
        .upsert(ids.map((nid) => ({ user_id: session.userId, notification_id: nid })) as never, {
          onConflict: "user_id,notification_id",
        });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
