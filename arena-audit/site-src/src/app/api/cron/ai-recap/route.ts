import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";
import { getMatchDetail } from "@/lib/fotmob/detail";
import { generateRecap, type RecapInput } from "@/lib/ai/recap";
import { pingIndexNow } from "@/lib/utils/indexNowPing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * CRON — AI recap for finished matches. Gated by CRON_SECRET.
 *
 * ?mode=recap&key=…&limit=10
 *
 * Finds site matches that (a) are ended, (b) have a fotmob_id, (c) have an
 * empty recap, pulls the full detail from the data worker (score, goal
 * events, stats, xG, h2h), generates the recap + meta description in the
 * site template, and saves them. Manual admin text is NEVER overwritten —
 * only empty fields are filled. Failures are non-fatal: the rule-based
 * SEO text already on the page keeps working when the AI is unavailable.
 */

const MAX_PER_RUN = 10;

export async function GET(req: NextRequest) {
  try {
    const expected = process.env.CRON_SECRET || "";
    if (!expected || (req.nextUrl.searchParams.get("key") ?? "") !== expected) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });
    if (!process.env.AI_API_KEY) {
      return NextResponse.json({ ok: true, skipped: "AI_API_KEY not set — recaps stay rule-based." });
    }

    const limit = Math.min(Number(req.nextUrl.searchParams.get("limit")) || MAX_PER_RUN, MAX_PER_RUN);

    // Ended matches with a FotMob id and no recap yet. Select what we need to
    // build RecapInput + update.
    const { data: rows, error } = await supabase
      .from("arena_live_matches")
      .select("id, title, home_team, away_team, competition, kickoff_at, status, fotmob_id, home_score, away_score, venue_name, venue_locality, venue_country, recap, meta_description")
      .eq("status", "ended")
      .not("fotmob_id", "is", null)
      .or("recap.is.null,recap.eq.,home_score.is.null,venue_name.is.null")
      .order("kickoff_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error("Could not load ended matches.");

    const results: { id: string; ok: boolean; note?: string }[] = [];
    const generated: { id: string; title: string; kickoff_at: string }[] = [];

    for (const row of (rows ?? []) as {
      id: string;
      title: string | null;
      format: string;
      home_team: string | null;
      away_team: string | null;
      competition: string | null;
      kickoff_at: string;
      fotmob_id: number;
      home_score: number | null;
      away_score: number | null;
      venue_name: string | null;
      venue_locality: string | null;
      venue_country: string | null;
      recap: string | null;
      meta_description: string | null;
    }[]) {
      try {
        // Manual text is sacred — skip if the admin wrote one meanwhile.
        if (row.recap && row.recap.trim()) {
          results.push({ id: row.id, ok: false, note: "manual recap exists — skipped" });
          continue;
        }
        // Always read the LIVE FotMob payload (cache bypass). FotMob has the
        // final score the moment the whistle goes; our KV copy is the only
        // thing that can lag behind — so never trust it here.
        let { detail, stale } = await getMatchDetail(Number(row.fotmob_id), { fresh: true });
        if (!detail || stale) {
          results.push({ id: row.id, ok: false, note: "no fresh worker detail" });
          continue;
        }
        // Worker state values: "pre" | "in" | "post" (post = finished).
        const st = (detail.status ?? "").toLowerCase();
        const stateFinished = st === "post" || /post|ft|ended|finished/.test(st);
        const kickoffMs = row.kickoff_at ? new Date(row.kickoff_at).getTime() : null;
        const hasScore = detail.home.score != null && detail.away.score != null;
        if (!stateFinished || !hasScore) {
          results.push({
            id: row.id,
            ok: false,
            note: hasScore
              ? `not finished yet (fotmob=${row.fotmob_id} state=${detail.status} score=${detail.home.score}-${detail.away.score} kickoff=${row.kickoff_at ?? "?"})`
              : `no score in feed (fotmob=${row.fotmob_id} state=${detail.status})`,
          });
          continue;
        }


        const input: RecapInput = {
          homeTeam: row.home_team || detail.home.name,
          awayTeam: row.away_team || detail.away.name,
          homeGoals: detail.home.score as number,
          awayGoals: detail.away.score as number,
          competition: row.competition ?? detail.league?.name ?? null,
          kickoffAt: row.kickoff_at,
          venue: detail.venue,
          venueCity: detail.venueCity,
          venueCapacity: (detail as unknown as { venueCapacity?: number | null }).venueCapacity ?? null,
          referee: detail.referee,
          attendance: (detail as unknown as { attendance?: number | null }).attendance ?? null,
          coaches: {
            home: detail.lineup.home?.coach ?? null,
            away: detail.lineup.away?.coach ?? null,
          },
          events: (detail.events as unknown as { type?: string; time?: number; player?: string | null; playerOut?: string | null; isHome?: boolean }[])
            .filter((e) => e.player || e.type === "AddedTime")
            .map((e) => ({
              type: e.type ?? "",
              side: (e.isHome ? "home" : "away") as "home" | "away",
              player: e.player ?? "",
              playerOut: e.playerOut ?? null,
              minute: typeof e.time === "number" ? e.time : null,
            })),
          topRated: [
            ...(detail.lineup.home?.players ?? []),
            ...(detail.lineup.away?.players ?? []),
          ]
            .filter((p) => typeof p.rating === "number")
            .sort((a, b) => (b.rating as number) - (a.rating as number))
            .slice(0, 4)
            .map((p) => ({
              side: detail.lineup.home?.players.some((hp) => hp.id === p.id) ? ("home" as const) : ("away" as const),
              name: p.lastName ?? p.name,
              rating: p.rating as number,
            })),
          topStats: detail.stats.rows
            .filter((r) => /possession|shots|corners|fouls/i.test(r.name ?? "") && r.home != null && r.away != null)
            .slice(0, 5)
            .map((r) => ({ name: r.name ?? "", home: r.home as string | number, away: r.away as string | number })),
          xg: detail.stats.xg,
          h2hSummary: detail.h2h.summary,
        };

        let recapModel: string | undefined;
        const update: Record<string, string | number> = {};
        const needsRecap = !row.recap || !row.recap.trim();
        if (needsRecap) {
          const recap = await generateRecap(input);
          if (!recap) {
            results.push({ id: row.id, ok: false, note: "AI unavailable or bad output — falls back to rule-based" });
            continue;
          }
          update.recap = recap.recap;
          recapModel = recap.model;
          // SEO headline — only if the admin hasn't written a title.
          if (recap.title && !row.title?.trim()) update.title = recap.title;
          // Meta description only if the admin hasn't set one.
          if (!row.meta_description || !row.meta_description.trim()) {
            update.meta_description = recap.metaDescription;
          }
        }
        // Final score + venue from the worker — only fill EMPTY fields; the
        // admin's manual values always win.
        if (row.home_score == null && detail.home.score != null) update.home_score = detail.home.score;
        if (row.away_score == null && detail.away.score != null) update.away_score = detail.away.score;
        if (!row.venue_name?.trim() && detail.venue?.trim()) update.venue_name = detail.venue.trim();
        if (!row.venue_locality?.trim() && detail.venueCity?.trim()) update.venue_locality = detail.venueCity.trim();
        if (!row.venue_country?.trim() && detail.venueCountry?.trim()) update.venue_country = detail.venueCountry.trim();
        if (!row.competition?.trim() && detail.league?.name?.trim()) update.competition = detail.league.name.trim();
        const { error: updErr } = await supabase
          .from("arena_live_matches")
          .update(update as never)
          .eq("id", row.id);
        if (updErr) {
          results.push({ id: row.id, ok: false, note: "db update failed" });
          continue;
        }
        results.push({ id: row.id, ok: true, note: needsRecap ? `recap saved (${recapModel ?? ""})` : "fields autofilled" });
        generated.push({ id: row.id, title: `${row.home_team ?? "Home"} vs ${row.away_team ?? "Away"}`, kickoff_at: row.kickoff_at });
      } catch {
        results.push({ id: row.id, ok: false, note: "unexpected error — skipped" });
      }
    }

    if (generated.length) {
      // Best-effort crawl ping for the updated pages (never throws).
      await pingIndexNow(generated).catch(() => {});
    }
    return NextResponse.json({
      ok: true,
      processed: results.length,
      generated: results.filter((r) => r.ok).length,
      aiConfigured: Boolean(process.env.AI_API_KEY),
      results,
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
