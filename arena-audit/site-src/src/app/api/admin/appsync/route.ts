import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

/**
 * POST /api/admin/appsync
 * Push app-facing data (matches + channels) to the second CF worker
 * ("app worker", separate Cloudflare account). Two modes:
 *   - body empty          → full sync (all non-ended + recent matches, all channels)
 *   - body { matchId }    → single-match sync (mid-day link change)
 * Config (CF dashboard env vars on this Pages/Worker project):
 *   APP_WORKER_URL   — e.g. https://app-worker.<subdomain>.workers.dev
 *   APP_WORKER_SECRET— shared secret; sent as "x-app-sync-key" header
 */

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "db_unavailable" }, { status: 500 });

    const workerUrl = (process.env.APP_WORKER_URL || "").replace(/\/+$/, "");
    const workerSecret = process.env.APP_WORKER_SECRET || "";
    if (!workerUrl || !workerSecret) {
      return NextResponse.json(
        { error: "APP_WORKER_URL / APP_WORKER_SECRET not configured" },
        { status: 500 },
      );
    }

    let matchId: string | null = null;
    try {
      const body = (await req.json()) as { matchId?: string } | null;
      if (body && typeof body.matchId === "string") matchId = body.matchId;
    } catch {
      // empty body = full sync
    }

    let payload: Record<string, unknown>;

    if (matchId) {
      const { data: m, error } = await supabase
        .from("arena_live_matches")
        .select(
          "id, title, format, home_team, away_team, competition, kickoff_at, status, thumbnail_url, app_description, meta_description, recap, recap_video_url, app_video_url, app_m3u8_main, app_m3u8_persian, app_referer, app_origin, app_user_agent, app_referer_persian, app_origin_persian, app_user_agent_persian, show_on_app, app_only",
        )
        .eq("id", matchId)
        .maybeSingle();
      if (error || !m) return NextResponse.json({ error: "match_not_found" }, { status: 404 });
      payload = { mode: "single", match: m, synced_at: new Date().toISOString() };
    } else {
      // Full sync: everything not ended (live/upcoming/scheduled) + recently
      // ended (48h, so recaps stay available), plus all channels.
      const cutoff = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
      const [{ data: matches, error: me }, { data: channels, error: ce }] = await Promise.all([
        supabase
          .from("arena_live_matches")
          .select(
            "id, title, format, home_team, away_team, competition, kickoff_at, status, thumbnail_url, app_description, meta_description, recap, recap_video_url, app_video_url, app_m3u8_main, app_m3u8_persian, app_referer, app_origin, app_user_agent, app_referer_persian, app_origin_persian, app_user_agent_persian, show_on_app, app_only",
          )
          .or(`status.neq.ended,kickoff_at.gte.${cutoff}`)
          .order("kickoff_at", { ascending: false })
          .limit(500),
        supabase
          .from("arena_live_channels")
          .select("id, name, category, logo_url, hls_url, app_description, sort_order, app_only, is_active, app_referer, app_origin, app_user_agent")
          .order("sort_order", { ascending: true }),
      ]);
      if (me) return NextResponse.json({ error: me.message }, { status: 500 });
      if (ce) return NextResponse.json({ error: ce.message }, { status: 500 });
      payload = {
        mode: "full",
        matches: matches || [],
        channels: channels || [],
        synced_at: new Date().toISOString(),
      };
    }

    const upstream = await fetch(`${workerUrl}/sync`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-app-sync-key": workerSecret,
      },
      body: JSON.stringify(payload),
    });

    if (!upstream.ok) {
      const text = await upstream.text().catch(() => "");
      return NextResponse.json(
        { error: `worker_${upstream.status}`, detail: text.slice(0, 200) },
        { status: 502 },
      );
    }

    const count = matchId
      ? 1
      : ((payload.matches as unknown[])?.length ?? 0);
    const chans = matchId ? 0 : ((payload.channels as unknown[])?.length ?? 0);
    return NextResponse.json({ ok: true, mode: matchId ? "single" : "full", count, channels: chans });
  } catch (e) {
    return toSafeErrorResponse(e);
  }
}
