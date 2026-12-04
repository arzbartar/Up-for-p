import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

export const revalidate = 0;

// Resolves a team's badge URL via TheSportsDB's free search endpoint,
// cached in arena_live_fd_cache (payload = { logo }) so each team name is
// looked up once ever. Badges are stable; TTL effectively doesn't matter
// because we serve the cached value even when expired (stale fallback).
//
// GET /api/team-logo?name=Germany → { logo: "https://..." | null }
export async function GET(req: NextRequest) {
  try {
    const name = (new URL(req.url).searchParams.get("name") || "").trim();
    if (!name || name.length > 60) return NextResponse.json({ logo: null });

    const key = `team_badge:${name.toLowerCase()}`;
    const supabase = getSupabaseServerClient();

    // 1) FotMob logo cache (populated by /api/cron/autocreate) — complete
    //    coverage for teams we track. 2) TheSportsDB fallback. 3) miss.
    if (supabase) {
      const { data: fm } = await supabase
        .from("arena_live_fd_cache")
        .select("payload")
        .eq("cache_key", `team_badge_fotmob:${name.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/\b(fc|sc|afc|cf|ac|as|ss|ssc|cd|club|deportivo|united|utd|ck)\b/g, "").replace(/[^a-z0-9]/g, "")}`)
        .maybeSingle();
      const frow = fm as { payload: { logo?: string | null } } | null;
      if (frow?.payload?.logo) return NextResponse.json({ logo: frow.payload.logo });
      const { data } = await supabase
        .from("arena_live_fd_cache")
        .select("payload")
        .eq("cache_key", key)
        .maybeSingle();
      const row = data as { payload: { logo?: string | null } } | null;
      if (row?.payload) return NextResponse.json({ logo: row.payload.logo ?? null });
    }

    // Not cached — look it up. A miss (null) is cached too, so repeated
    // misses don't hammer TheSportsDB's rate limits.
    let logo: string | null = null;
    try {
      const res = await fetch(
        `https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t=${encodeURIComponent(name)}`,
        { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) }
      );
      if (res.ok) {
        const body = (await res.json()) as { teams?: { strBadge?: string; strTeamBadge?: string }[] | null };
        const team = body.teams?.[0];
        logo = team?.strBadge || team?.strTeamBadge || null;
      }
    } catch {
      // network error → logo stays null, cached below only if supabase exists
    }

    if (supabase) {
      await supabase
        .from("arena_live_fd_cache")
        .upsert(
          { cache_key: key, payload: { logo }, fetched_at: new Date().toISOString() } as never,
          { onConflict: "cache_key" }
        );
    }

    return NextResponse.json({ logo });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
