import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";
import { pingIndexNow } from "@/lib/utils/indexNowPing";
import { mirrorPoster } from "@/lib/utils/mirrorPoster";
import { loadPpvFeed, footballEvents, parseTeams, eventEmbeds } from "@/lib/utils/ppvFeed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * CRON (per user, Oct 2026): ppv.st ONLY — sets embed_code from the event's
 * pre-built iframes (main first, then substreams) for upcoming matches, and
 * backfills thumbnail_url with the event poster. Never overwrites existing
 * values. Gated by CRON_SECRET.
 *
 * (streamed.pk was shut down Oct 27, 2026 — replaced by ppv.st adapter.)
 */

const MARKER = "taifood-blog.asia"; // ppv.st embed host — identifies robot-filled slots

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

  try {
    const feed = await loadPpvFeed();
    const events = footballEvents(feed);
    const now = new Date();
    const until = new Date(now.getTime() + 36 * 3600 * 1000); // today remaining + tomorrow tail
    const { data: matches, error } = await supabase
      .from("arena_live_matches")
      .select("id, title, home_team, away_team, kickoff_at, status, embed_code, embed_code_backup, embed_code_backup2, thumbnail_url")
      .eq("status", "upcoming")
      .gte("kickoff_at", now.toISOString())
      .lt("kickoff_at", until.toISOString())
      .order("kickoff_at", { ascending: true });
    if (error) throw new Error("db " + error.message);

    type M = {
      id: string; title: string; home_team: string | null; away_team: string | null;
      kickoff_at: string; status: string; embed_code: string | null; embed_code_backup: string | null; embed_code_backup2: string | null; thumbnail_url: string | null;
    };

    const results: { id: string; match: string; action: string }[] = [];
    const pinged: M[] = [];
    // CF Workers cap: 50 subrequests/invocation. Budget the per-match work;
    // matches beyond budget defer to the next cron run (kickoff-ordered, so
    // the nearest matches always get served first).
    // Optional ?limit=N caps matches processed per run — used by the chained
    // call from autocreate so the in-process run stays fast (it must finish
    // within the parent's budget); the 2-hourly runs use the full budget.
    const limitRaw = Number(req.nextUrl.searchParams.get("limit") || "");
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? limitRaw : Infinity;
    let budget = 45;
    // Per-match worst-case cost: poster mirror (worker fetch + cache select +
    // upsert = 3) + row patch upsert (1) = 4. The feed is fetched once.
    const costOf = (m: M) => 1 + (m.thumbnail_url ? 0 : 3);

    let processed = 0;
    for (const m of (matches ?? []) as M[]) {
      if (processed >= limit) { results.push({ id: m.id, match: m.title || "", action: "deferred (chained limit) — next run" }); continue; }
      processed++;
      const koMs = new Date(m.kickoff_at).getTime();
      const label = m.title || `${m.home_team} vs ${m.away_team}`;
      if (m.embed_code && m.embed_code_backup && m.embed_code_backup2 && m.thumbnail_url) {
        results.push({ id: m.id, match: label, action: "ok (full)" });
        continue; // all slots full — no fetch needed
      }
      const ev = events.find((f) => {
        if (Math.abs(f.starts_at * 1000 - koMs) > 26 * 3600 * 1000) return false;
        const teams = parseTeams(f.name);
        if (!teams) return false;
        return (
          (fuzzyPair(m.home_team ?? "", teams.home) && fuzzyPair(m.away_team ?? "", teams.away)) ||
          (fuzzyPair(m.home_team ?? "", teams.away) && fuzzyPair(m.away_team ?? "", teams.home))
        );
      });
      if (!ev) {
        results.push({ id: m.id, match: label, action: "ppv: no fixture matched" });
        continue;
      }
      const cost = costOf(m);
      if (cost > budget) {
        results.push({ id: m.id, match: label, action: "deferred (subrequest budget) — next run" });
        continue;
      }
      budget -= cost;

      const patch: Record<string, string> = {};
      // Multi-embed per user: primary = first iframe (main feed), backup /
      // backup2 = substream iframes (alternate commentary/servers).
      // GUARD (user bug report Nov 15): a manually-created match (user sets
      // embeds early, leaves box 1-2 empty for cron) must NEVER get its
      // hand-set embed overwritten by a fuzzy feed match — that both destroys
      // the manual embed and tags the row with MARKER, letting the prune
      // below DELETE the user's match when the feed drops it. Fill only
      // EMPTY slots; existing values are untouchable.
      const embeds = eventEmbeds(ev);
      if (embeds.length) {
        if (embeds[0] && !m.embed_code) patch.embed_code = embeds[0];
        if (embeds[1] && !m.embed_code_backup) patch.embed_code_backup = embeds[1];
        if (embeds[2] && !m.embed_code_backup2) patch.embed_code_backup2 = embeds[2];
      }
      if (ev.poster && !m.thumbnail_url) {
        // Mirror the poster to the Telegram host and store the self-hosted
        // /api/image link (survives source outages; same as manual upload).
        // Fallback to the raw URL if the mirror fails.
        const hosted = await mirrorPoster(ev.poster);
        patch.thumbnail_url = hosted ?? ev.poster;
      }

      // Only write when something actually changed (embed URL rotated, etc.)
      if (!Object.keys(patch).length) {
        results.push({ id: m.id, match: label, action: "ok (unchanged)" });
        continue;
      }
      const { error: upErr } = await supabase
        .from("arena_live_matches")
        .update(patch as never)
        .eq("id", m.id);
      const filled = !upErr && Object.keys(patch).some((k) => k.startsWith("embed_code"));
      if (filled) pinged.push(m);
      results.push({
        id: m.id,
        match: label,
        action: upErr ? `failed: ${upErr.message}` : Object.keys(patch).join(" + ") + " set",
      });
    }
    // Newly watchable pages (embeds just filled) → instant-index ping.
    if (pinged.length) await pingIndexNow(pinged);

    // Prune: robot-created upcoming matches (ppv embeds) that no longer exist
    // in the ppv feed (cancelled/renamed fixtures) — keeps the panel clean
    // without manual deletes. Manual/user matches (no marker) are untouched.
    // GUARD (Nov 15): a manual match whose slots the cron partially filled can
    // carry BOTH a hand-set embed and a MARKER embed — only prune when the
    // feed filled ALL slot(s) that exist (every non-empty slot is MARKER
    // tagged). If any slot lacks the marker it is user content → never delete.
    const pruned: string[] = [];
    for (const m of (matches ?? []) as M[]) {
      if (!m.embed_code || !m.embed_code.includes(MARKER)) continue;
      const slots = [m.embed_code, m.embed_code_backup, m.embed_code_backup2].filter(Boolean) as string[];
      const allRobot = slots.every((s) => s.includes(MARKER));
      if (!allRobot) continue;
      const koMs = new Date(m.kickoff_at).getTime();
      const still = events.some((f) => {
        if (Math.abs(f.starts_at * 1000 - koMs) > 26 * 3600 * 1000) return false;
        const teams = parseTeams(f.name);
        if (!teams) return false;
        return (
          (fuzzyPair(m.home_team ?? "", teams.home) && fuzzyPair(m.away_team ?? "", teams.away)) ||
          (fuzzyPair(m.home_team ?? "", teams.away) && fuzzyPair(m.away_team ?? "", teams.home))
        );
      });
      if (!still) {
        const { error: delErr } = await supabase
          .from("arena_live_matches")
          .delete()
          .eq("id", m.id);
        if (!delErr) pruned.push(m.title || `${m.home_team} vs ${m.away_team}`);
      }
    }

    return NextResponse.json({ ok: true, feed: events.length, upcoming: (matches ?? []).length, results, pruned });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
