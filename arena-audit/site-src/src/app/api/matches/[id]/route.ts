import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";
import { effectiveMatchStatus } from "@/lib/utils/matchStatus";
import { getViewerCount } from "@/lib/utils/viewerCount";
import { toPlayableUrl } from "@/lib/utils/streamProxy";
import { rateLimit, clientIp, tooManyRequests } from "@/lib/utils/rateLimit";

// Per-instance short cache for match data payloads (Supabase egress saver).
const matchDataCache = new Map<string, { at: number; base: Record<string, unknown> }>();

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    // Anti-bot (Nov 17): a node-script from MTN Nigeria hammered this
    // endpoint ~0.7s cadence on one match, burning worker CPU (1102s).
    // Signed-in users (the app + website players) pass untouched — the site
    // player only fetches on load/quality-switch. Block known script UAs
    // outright; rate-limit everything else per IP.
    const ua = (req.headers.get("user-agent") || "").toLowerCase();
    if (/^(node|python-requests|curl|wget|httpclient|okhttp\/|scrapy|axios\/)/.test(ua)) {
      return NextResponse.json({ error: "Blocked." }, { status: 403 });
    }
    const rl = await rateLimit(`matchdata:ip:${clientIp(req)}`, 30, 60);
    if (!rl.allowed) return tooManyRequests(rl.retryAfter);

    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: "Match data source not configured." }, { status: 503 });
    }

    const { data, error } = await supabase
      .from("arena_live_matches")
      .select(
        "id, title, format, home_team, away_team, competition, kickoff_at, status, thumbnail_url, embed_code, embed_code_backup, embed_code_backup2, embed_code_iran, hd_url, hd_url_iran, app_only, public_embed, public_embed_backup, public_embed_backup2, public_embed_iran"
      )
      .eq("id", id)
      .maybeSingle();

    if (error) throw new Error("Could not load match.");
    if (!data) return NextResponse.json({ error: "Match not found." }, { status: 404 });

    const match = data as {
      id: string;
      title: string;
      format: "vs" | "event";
      home_team: string | null;
      away_team: string | null;
      competition: string | null;
      kickoff_at: string;
      status: string;
      thumbnail_url: string | null;
      embed_code: string | null;
      embed_code_backup: string | null;
      embed_code_backup2: string | null;
      embed_code_iran: string | null;
      hd_url: string | null;
      hd_url_iran: string | null;
      hd_url_iran_backup: string | null;
      hd_url_iran_backup2: string | null;
    };

    // Any signed-in member can watch — membership itself is the gate now,
    // and membership is invite-only.
    const session = await getSession(req);
    const canWatch = session !== null;

    const {
      embed_code,
      embed_code_backup,
      embed_code_backup2,
      embed_code_iran,
      hd_url,
      hd_url_iran,
      hd_url_iran_backup,
      hd_url_iran_backup2,
      ...publicFields
    } = match;

    let isFollowing = false;
    if (canWatch && session) {
      const { data: followRow } = await supabase
        .from("arena_live_match_follows")
        .select("match_id")
        .eq("user_id", session.userId)
        .eq("match_id", id)
        .maybeSingle();
      isFollowing = followRow !== null;
    }

    // Playlist-channel resolution can fail (playlist unreachable, channel
    // renamed). Surface it as a player error, not a 500 page.
    async function safeHls(raw: string | null): Promise<string | null> {
      try {
        return await toPlayableUrl(raw);
      } catch (err) {
        console.warn("[streams]", err instanceof Error ? err.message : err);
        return null;
      }
    }

    // Kickoff gate: for upcoming matches the stream links stay hidden until
    // 10 minutes before kickoff (admin sets links the night before — they
    // must not leak early). Live/ended matches are unaffected.
    const status = effectiveMatchStatus(match.status as "upcoming" | "live" | "ended", match.kickoff_at);
    const msToKickoff = new Date(match.kickoff_at).getTime() - Date.now();
    const kickoffGate = status === "upcoming" && msToKickoff > 10 * 60 * 1000;

    // Egress saver: the Supabase row (4 embed-code columns) is identical for
    // everyone — cache it per match for 60s and only recompute per-user bits.
    const cacheKey = "matchdata:" + id;
    let cached = matchDataCache.get(cacheKey);
    if (!cached || Date.now() - cached.at > 60_000) {
      const base = {
        ...publicFields,
        status,
        canWatch: canWatch && !kickoffGate,
        appOnly: (data as { app_only?: boolean }).app_only === true,
      publicEmbed: (data as { public_embed?: boolean | null }).public_embed === true,
      publicEmbedBackup: (data as { public_embed_backup?: boolean | null }).public_embed_backup === true,
      publicEmbedBackup2: (data as { public_embed_backup2?: boolean | null }).public_embed_backup2 === true,
      // Publishable embed codes — exposed regardless of kickoff/watch state so
      // the under-player copy box works before the stream unlocks. Only codes
      // whose publish tick is on are included; codes are public by design.
      embeds: [
        ...((data as { public_embed?: boolean | null }).public_embed && embed_code ? [{ slot: 0, label: "Main", code: embed_code }] : []),
        ...((data as { public_embed_backup?: boolean | null }).public_embed_backup && embed_code_backup ? [{ slot: 1, label: "Backup 1", code: embed_code_backup }] : []),
        ...((data as { public_embed_backup2?: boolean | null }).public_embed_backup2 && embed_code_backup2 ? [{ slot: 2, label: "Backup 2", code: embed_code_backup2 }] : []),
        ...((data as { public_embed_iran?: boolean | null }).public_embed_iran && embed_code_iran ? [{ slot: 3, label: "Persian-1", code: embed_code_iran }] : []),
      ] as { slot: number; label: string; code: string }[],
        kickoffGate,
        msToKickoff,
      };
      cached = { at: Date.now(), base };
      matchDataCache.set(cacheKey, cached);
      if (matchDataCache.size > 500) {
        for (const [k, v] of matchDataCache) if (Date.now() - v.at > 60_000) matchDataCache.delete(k);
      }
    }
    return NextResponse.json({
      ...cached.base,
      isFollowing,
      viewerCount: await getViewerCount(supabase, id),
      streams: canWatch && !kickoffGate
        ? {
            embed: embed_code,
            embedBackup: embed_code_backup,
            embedBackup2: embed_code_backup2,
            hlsUrl: await safeHls(hd_url),
            embedIran: embed_code_iran,
            hlsUrlIran: await safeHls(hd_url_iran),
            hlsUrlIranBackup: await safeHls(hd_url_iran_backup),
            hlsUrlIranBackup2: await safeHls(hd_url_iran_backup2),
          }
        : null,
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
