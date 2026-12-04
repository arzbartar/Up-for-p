import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";
import { pingIndexNow } from "@/lib/utils/indexNowPing";
import { findFotMobMatch } from "@/lib/fotmob/detail";
import { loadPpvFeed, footballEvents, parseTeams } from "@/lib/utils/ppvFeed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * CRON (per user, Oct 2026): ppv.st is the SINGLE source — fixtures, kickoff
 * times and posters come from it (streamed.pk was shut down Oct 27, 2026).
 *
 * Creates upcoming football matches for TODAY (remaining) + TOMORROW in
 * Tehran time. Idempotent: same normalized team pair within ±26h of the
 * kickoff is skipped. Gated by CRON_SECRET.
 */

const TEHRAN_OFFSET_MS = 3.5 * 3600 * 1000; // UTC+3:30, no DST

function norm(s: string): string {
  return (s || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\b(fc|sc|afc|cf|ac|as|ss|ssc|cd|club|deportivo|united|utd|ck)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function fuzzyPair(a: string, b: string): boolean {
  const na = norm(a);
  const nb = norm(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.length > 3 && nb.length > 3 && (na.includes(nb) || nb.includes(na))) return true;
  return false;
}

export async function GET(req: NextRequest) {
  const expected = process.env.CRON_SECRET || "";
  if (!expected || (req.nextUrl.searchParams.get("key") ?? "") !== expected) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const supabase = getSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

  const insertedForPing: Array<{ id: string; title: string; format: string; home_team: string; away_team: string; kickoff_at: string }> = [];
  try {
    const feed = await loadPpvFeed();
    const events = footballEvents(feed);

    const now = Date.now();
    // User rule (final Oct 28): rolling window — exactly the NEXT 24 HOURS
    // from the run moment [now, now + 24h). Daily run at 03:30 Tehran keeps
    // continuous coverage with no calendar-day edge cases.
    const endOfTodayTehran = now + 24 * 3600 * 1000;

    const created: string[] = [];
    let skippedWindow = 0;
    const inWindow: {
      home: string; away: string; startsAtMs: number; poster: string | null; league: string | null;
    }[] = [];
    for (const ev of events) {
      const startsAtMs = ev.starts_at * 1000;
      if (
        !ev.starts_at ||
        startsAtMs < now ||
        startsAtMs >= endOfTodayTehran
      ) {
        skippedWindow++;
        continue;
      }
      const teams = parseTeams(ev.name);
      if (!teams) continue; // non "A vs B" events skip
      inWindow.push({
        home: teams.home,
        away: teams.away,
        startsAtMs,
        poster: ev.poster ?? null,
        league: ev.tag ?? null,
      });
    }

    type Row = { id: string; home_team: string | null; away_team: string | null; kickoff_at: string; thumbnail_url: string | null; embed_code: string | null };
    const { data: existingRowsData } = inWindow.length
      ? await supabase
          .from("arena_live_matches")
          .select("id, home_team, away_team, kickoff_at, thumbnail_url, embed_code, status")
          .gte("kickoff_at", new Date(now - 72 * 3600 * 1000).toISOString())
          .lte("kickoff_at", new Date(endOfTodayTehran + 72 * 3600 * 1000).toISOString())
      : { data: [] };
    const existingRows = (existingRowsData ?? []) as Row[];

    for (const m of inWindow) {
      const home = m.home;
      const away = m.away;
      const kickoff = new Date(m.startsAtMs).toISOString();

      // Dedupe against a BULK pre-fetched candidate set (one query for the
      // whole window — a full Tehran day can hold 40+ events and per-event
      // selects would blow the 50-subrequest worker cap).
      const dup = existingRows.find(
        (r) =>
          (fuzzyPair(home, r.home_team ?? "") && fuzzyPair(away, r.away_team ?? "")) ||
          (fuzzyPair(home, r.away_team ?? "") && fuzzyPair(away, r.home_team ?? ""))
      );
      if (dup) {
        // Backfill poster/league on pre-existing matches that lack them.
        const patch: Record<string, string> = {};
        if (m.poster && !dup.thumbnail_url) patch.thumbnail_url = m.poster;
        if (Object.keys(patch).length) {
          await supabase.from("arena_live_matches").update(patch as never).eq("id", dup.id);
          created.push(`${home} vs ${away} — backfilled ${Object.keys(patch).join(",")}`);
        }
        continue;
      }

      // .select("id") is REQUIRED: PostgREST returns the inserted row only
      // with return=representation — without it insData is null and the
      // IndexNow ping would get empty ids and submit broken URLs.
      const { data: insData, error: insErr } = await supabase
        .from("arena_live_matches")
        .insert({
          title: `${home} vs ${away}`,
          format: "vs",
          home_team: home,
          away_team: away,
          competition: m.league,
          kickoff_at: kickoff,
          status: "upcoming",
          thumbnail_url: m.poster,
          // Auto-created matches are NEVER in the app by default: the admin
          // opts each one in manually (app shows only matches we actually
          // have stream links for). Website stays live for SEO regardless.
          show_on_app: false,
        } as never)
        .select("id");
      // Stage 3: auto-link the FotMob match id (best-effort, never blocks
      // creation). Exact team-name match on the worker's ±1-day feed; the
      // admin can still fix it manually via the panel's finder.
      if (!insErr) {
        try {
          const dateKey = new Date(kickoff).toISOString().slice(0, 10);
          const cands = await findFotMobMatch(dateKey, home, away);
          const best = cands.find((c) => c.state !== "not-started") ?? cands[0];
          if (best) {
            await supabase.from("arena_live_matches").update({ fotmob_id: best.matchId } as never).eq("id", (insData as { id: string }[] | null)?.[0]?.id ?? "");
          }
        } catch { /* linking is optional — ignore failures */ }
      }
      if (!insErr) {
        created.push(`${home} vs ${away} (${kickoff})`);
        const newId = (insData as { id: string }[] | null)?.[0]?.id ?? "";
        insertedForPing.push({
          id: newId,
          title: `${home} vs ${away}`,
          format: "vs",
          home_team: home,
          away_team: away,
          kickoff_at: kickoff,
        });
      }
    }
    // Instant-index ping for newly created match pages (best-effort).
    // ALSO re-ping every upcoming match page: runs that fired before the ping
    // feature shipped (or while CRON_SECRET was unset) left pages unpinged —
    // IndexNow dedupes repeat URLs, so this is safe and self-healing.
    try {
      const supabasePing = getSupabaseServerClient();
      if (supabasePing) {
        // 7-day lookback (was 24h): matches created before the IndexNow ping
        // feature shipped (or by runs where it failed silently) were never
        // pinged. Re-pinging is free — IndexNow dedupes — and self-heals the
        // whole week instead of only today's batch.
        const since = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
        const { data: recentMatches } = await supabasePing
          .from("arena_live_matches")
          .select("id, title, format, home_team, away_team, kickoff_at")
          .gte("kickoff_at", since)
          .neq("status", "ended")
          .limit(100);
        const all = [...(recentMatches ?? [])].map((m) => m as unknown as Parameters<typeof pingIndexNow>[0][number]);
        const seen = new Set(all.map((m) => m.id));
        for (const m of insertedForPing) if (!seen.has(m.id)) all.push(m);
        if (all.length) await pingIndexNow(all);
      } else if (insertedForPing.length) {
        await pingIndexNow(insertedForPing);
      }
    } catch {
      // best-effort only
    }

    // Chain autostream in-process: matches created at 07:30/19:30 Tehran got
    // watched before the 2-hourly autostream ran → "Could not load match" on
    // live games (user report Oct 27). Running it here closes that gap.
    let chained: { ok?: boolean; filled?: number } | null = null;
    try {
      const origin = req.nextUrl.origin;
      const chainRes = await fetch(
        `${origin}/api/cron/autostream?key=${encodeURIComponent(expected)}&limit=12`,
        { signal: AbortSignal.timeout(55000) }
      );
      if (chainRes.ok) chained = (await chainRes.json()) as { ok?: boolean; filled?: number };
    } catch {
      // ignore — the 2-hourly autostream still covers it
    }

    return NextResponse.json({
      ok: true,
      feed: events.length,
      inWindow: inWindow.length,
      created,
      skippedWindow,
      chained: chained ? "ok" : "skipped/failed (2-hourly run will cover)",
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
