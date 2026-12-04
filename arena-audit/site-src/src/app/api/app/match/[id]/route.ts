import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";
import { effectiveMatchStatus } from "@/lib/utils/matchStatus";
import { verifySession } from "@/lib/utils/session";
import { getViewerCount } from "@/lib/utils/viewerCount";

/**
 * Mobile-app match detail (v2).
 *
 * GET /api/app/match/<id>   (Authorization: Bearer <token> REQUIRED)
 *   → match fields + app_streams[]
 *
 * Streams are the app-specific direct m3u8 links set from the admin panel:
 *   app_m3u8_main    → "Main app"
 *   app_m3u8_persian → "Persian app"
 * Referer/UA headers for the app's player come from app_referer / app_user_agent
 * (fallback: the match's referer_header / user_agent used by the site proxy).
 * Website embeds are NOT exposed to the app.
 */

export const revalidate = 0;

interface Row {
  id: string;
  title: string;
  competition: string | null;
  kickoff_at: string;
  status: string;
  thumbnail_url: string | null;
  app_description: string | null;
  recap: string | null;
  recap_video_url: string | null;
  app_video_url: string | null;
  app_m3u8_main: string | null;
  app_m3u8_persian: string | null;
  app_referer: string | null;
  app_origin?: string | null;
  app_referer_persian?: string | null;
  app_origin_persian?: string | null;
  app_user_agent_persian?: string | null;
  app_user_agent: string | null;
  referer_header: string | null;
  user_agent: string | null;
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "unavailable" }, { status: 503 });

    // Login required for stream URLs (public feed stays open).
    const auth = req.headers.get("authorization") || "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    const session = token ? await verifySession(token).catch(() => null) : null;
    if (!session || session.expiresAt < Date.now()) {
      return NextResponse.json({ error: "signin_required" }, { status: 401 });
    }

    const { id } = await params;
    const { data, error } = await supabase
      .from("arena_live_matches")
      .select(
        "id, title, competition, kickoff_at, status, thumbnail_url, app_description, recap, recap_video_url, app_video_url, app_m3u8_main, app_m3u8_persian, app_referer, app_origin, app_user_agent, app_referer_persian, app_origin_persian, app_user_agent_persian, referer_header, user_agent, app_only",
      )
      .eq("id", id)
      .maybeSingle();
    if (error || !data) return NextResponse.json({ error: "not found" }, { status: 404 });
    const m = data as Row;

    const status = effectiveMatchStatus(m.status as "upcoming" | "live" | "ended", m.kickoff_at);
    const msToKickoff = new Date(m.kickoff_at).getTime() - Date.now();
    const gate = status === "upcoming" && msToKickoff > 10 * 60 * 1000;

    const headers = {
      referer: m.app_referer || m.referer_header || null,
      origin: m.app_origin || null,
      user_agent: m.app_user_agent || m.user_agent || null,
    };

    const app_streams: { kind: "hls"; label: string; url: string; headers?: Record<string, string | null> }[] = [];
    if (!gate) {
      const mainHeaders = {
        referer: m.app_referer || m.referer_header || null,
        origin: m.app_origin || null,
        user_agent: m.app_user_agent || m.user_agent || null,
      };
      const persianHeaders = {
        referer: m.app_referer_persian || mainHeaders.referer,
        origin: m.app_origin_persian || mainHeaders.origin,
        user_agent: m.app_user_agent_persian || mainHeaders.user_agent,
      };
      if (m.app_m3u8_main) app_streams.push({ kind: "hls", label: "Main app", url: m.app_m3u8_main, headers: mainHeaders });
      if (m.app_m3u8_persian) app_streams.push({ kind: "hls", label: "Persian app", url: m.app_m3u8_persian, headers: persianHeaders });
    }

    // Quality variants (app master playlist): ONE master playlist per source
    // (Main / Persian) containing ALL quality variants as #EXT-X-STREAM-INF.
    // The player opens the master and its native quality menu (HD pill)
    // lists every variant — no separate per-quality buttons in the source
    // list. Old apps see one "Main" row and still play (master is HLS).
    const qualities: { label: string; url: string; masterUrl: string; headers: Record<string, string | null> }[] = [];
    if (!gate) {
      const { data: qRows } = await supabase
        .from("arena_live_match_qualities")
        .select("label, url, referer, user_agent, sort_order")
        .eq("match_id", id)
        .order("sort_order", { ascending: true });
      const rows = (qRows ?? []) as { label: string; url: string; referer: string | null; user_agent: string | null; sort_order: number }[];
      if (rows.length) {
        // The master URL carries the caller's session token in ?t= so the
        // player can fetch it without headers.
        // Absolute URL — the app player passes it verbatim to ExoPlayer,
        // relative paths would not resolve. Token rides in ?t= (short-lived
        // session JWT) so the player can fetch the master without headers.
        const siteBase = (process.env.NEXT_PUBLIC_SITE_URL || "https://arenalive.ir").replace(/\/+$/, "");
        const masterUrl = `${siteBase}/api/master-match/${m.id}.m3u8?t=${encodeURIComponent(token)}`;
        qualities.push({
          label: "Main",
          url: masterUrl,
          masterUrl,
          headers: {
            referer: m.app_referer || m.referer_header || null,
            origin: m.app_origin || null,
            user_agent: m.app_user_agent || m.user_agent || null,
          },
        });
        app_streams.push({
          kind: "hls",
          label: "Main",
          url: masterUrl,
          headers: {
            referer: m.app_referer || m.referer_header || null,
            origin: m.app_origin || null,
            user_agent: m.app_user_agent || m.user_agent || null,
          },
        });
      }
    }

    return NextResponse.json({
      id: m.id,
      title: m.title,
      description: m.app_description || m.recap || null,
      recap: m.recap || null,
      recap_video_url: m.app_video_url || m.recap_video_url || null,
      competition: m.competition,
      kickoff_at: m.kickoff_at,
      status,
      ms_to_kickoff: msToKickoff,
      thumbnail: m.thumbnail_url && /^https?:\/\//i.test(m.thumbnail_url)
        ? `/api/app/img?u=${encodeURIComponent(m.thumbnail_url)}`
        : m.thumbnail_url,
      viewer_count: await getViewerCount(supabase, id),
      headers,
      app_streams,
      qualities,
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
