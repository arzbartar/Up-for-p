import "server-only";
import { getSupabaseServerClient } from "@/lib/supabase/server";

// Match detail (stats / events / lineups / H2H) — thin client for the Arena
// Data Worker's /match/<id> route. The worker owns the FotMob fetch chain,
// KV caching (live 60s, FT ~forever) and stale fallback; here we add a
// Supabase second-layer cache so the site still serves the last known-good
// detail payload if the data worker is briefly unreachable.
//
// Consumed by:
//   - /matches/<id>/summary  (standalone SEO page, en + /fa /ar mirrors)
//   - lineup section under the live match page (server component)

const DATA_BASE = process.env.DATA_WORKER_URL?.replace(/\/$/, "");
const DATA_TOKEN = process.env.DATA_WORKER_TOKEN;

export interface DetailEvent {
  type: string; // goal | own-goal | penalty | yellow-card | red-card | substitution | missed-penalty
  timeStr: string;
  playerName: string;
  home: boolean; // true = home team event
  awayScore: number;
  homeScore: number;
}

export interface DetailPlayer {
  id: number;
  name: string;
  lastName?: string | null;
  shirt: number | null;
  pos: string | null;
  x: number | null; // verticalLayout pitch coordinates 0..1
  y: number | null;
  rating: number | null;
}

export interface DetailLineup {
  formation: string | null;
  coach: string | null;
  players: DetailPlayer[];
  bench: DetailPlayer[];
}

export interface DetailStatRow {
  section: string;
  name: string;
  home: string | number | null;
  away: string | number | null;
}

export interface MatchDetail {
  matchId: number;
  utcTime: string | null;
  league: { id: number; name: string; round?: string | null; countryCode?: string | null } | null;
  home: { id: number | null; name: string; shortName?: string | null; score: number | null };
  away: { id: number | null; name: string; shortName?: string | null; score: number | null };
  status: string | null; // pre | in-play-live | played (FotMob state)
  events: DetailEvent[];
  stats: { xg: { home: number | null; away: number | null } | null; rows: DetailStatRow[] };
  lineup: { home: DetailLineup | null; away: DetailLineup | null };
  referee: string | null;
  venue: string | null;
  venueCity: string | null;
  venueCountry: string | null;
  venueCapacity: number | null;
  attendance: number | null;
  h2h: {
    summary: [number, number, number] | null; // [homeWins, draws, awayWins]
    matches: { utcTime: string; home: string; away: string; homeId: number | null; awayId: number | null; score: string; league: string }[];
  };
  cached: boolean;
}

interface CacheBox {
  payload: MatchDetail | null;
  fetchedAt: number;
}

const MEMORY = new Map<string, CacheBox>();

async function readCache(key: string): Promise<CacheBox | null> {
  const hit = MEMORY.get(key);
  if (hit) return hit;
  const supabase = getSupabaseServerClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("arena_live_fd_cache")
    .select("payload, fetched_at")
    .eq("cache_key", key)
    .maybeSingle();
  const row = data as { payload: MatchDetail; fetched_at: string } | null;
  if (!row) return null;
  const box: CacheBox = { payload: row.payload, fetchedAt: new Date(row.fetched_at).getTime() };
  MEMORY.set(key, box);
  return box;
}

async function writeCache(key: string, box: CacheBox): Promise<void> {
  MEMORY.set(key, box);
  try {
    const supabase = getSupabaseServerClient();
    if (!supabase) return;
    await supabase
      .from("arena_live_fd_cache")
      .upsert({ cache_key: key, payload: box.payload, fetched_at: new Date().toISOString() } as never, { onConflict: "cache_key" });
  } catch {
    // cache write failures must never break rendering
  }
}


// ---------------- worker payload normalization ----------------
// The worker's trim shape: lineups:{available,home:{formation,coach,starters,bench?},away:...}
// (absent entirely until lineups are announced), stats:null until in-play, events:[].
// Normalize to the strict interfaces below so a missing/odd field can never
// crash a page render.

interface RawPlayer { id?: number; name?: string; lastName?: string | null; shirt?: string | number; pos?: string | number; x?: number; y?: number; rating?: number }
interface RawTeamLineup { formation?: string; coach?: string; starters?: RawPlayer[]; players?: RawPlayer[]; bench?: RawPlayer[]; subs?: RawPlayer[] }

function mapPlayers(list: RawPlayer[] | undefined): DetailPlayer[] {
  if (!Array.isArray(list)) return [];
  return list.map((p) => ({
    id: typeof p.id === "number" ? p.id : Math.random(),
    name: typeof p.name === "string" ? p.name : "",
    lastName: typeof p.lastName === "string" && p.lastName ? p.lastName : null,
    shirt: p.shirt != null ? Number(p.shirt) || null : null,
    pos: typeof p.pos === "string" ? p.pos : null,
    x: typeof p.x === "number" ? p.x : null,
    y: typeof p.y === "number" ? p.y : null,
    rating: typeof p.rating === "number" ? p.rating : null,
  }));
}

function mapTeamLineup(t: RawTeamLineup | undefined): DetailLineup | null {
  if (!t || typeof t !== "object") return null;
  const players = mapPlayers(t.starters ?? t.players);
  if (!players.length) return null;
  return {
    formation: typeof t.formation === "string" ? t.formation : null,
    coach: typeof t.coach === "string" ? t.coach : null,
    players,
    bench: mapPlayers(t.bench ?? t.subs),
  };
}

function normalizeDetail(raw: Record<string, unknown>): MatchDetail {
  const home = (raw.home ?? {}) as { id?: number; name?: string; shortName?: string; score?: number };
  const away = (raw.away ?? {}) as { id?: number; name?: string; shortName?: string; score?: number };
  const league = (raw.league ?? null) as MatchDetail["league"];
  const rawStats = (raw.stats ?? null) as { xg?: { home?: number | string; away?: number | string }; rows?: { section?: string; name?: string; title?: string; home?: string | number; away?: string | number }[] } | null;
  const rawLineups = (raw.lineups ?? raw.lineup ?? null) as { home?: RawTeamLineup; away?: RawTeamLineup } | null;
  const rawH2H = (raw.h2h ?? {}) as { summary?: [number, number, number] | { homeWins?: number; draws?: number; awayWins?: number }; matches?: { utcTime?: string; home?: string; away?: string; homeId?: number | string; awayId?: number | string; score?: string; league?: string }[] };

  return {
    matchId: typeof raw.id === "number" ? raw.id : typeof raw.matchId === "number" ? raw.matchId : 0,
    utcTime: typeof raw.utcTime === "string" ? raw.utcTime : null,
    league,
    home: { id: Number(home.id) || null, name: home.name ?? "", shortName: home.shortName ?? null, score: typeof home.score === "number" ? home.score : null },
    away: { id: Number(away.id) || null, name: away.name ?? "", shortName: away.shortName ?? null, score: typeof away.score === "number" ? away.score : null },
    status: typeof raw.state === "string" ? raw.state : typeof raw.status === "string" ? raw.status : null,
    events: Array.isArray(raw.events) ? (raw.events as DetailEvent[]) : [],
    stats: {
      xg: rawStats?.xg ? { home: rawStats.xg.home != null ? Number(rawStats.xg.home) || null : null, away: rawStats.xg.away != null ? Number(rawStats.xg.away) || null : null } : null,
      rows: Array.isArray(rawStats?.rows)
        ? rawStats!.rows.map((r) => ({
            section: r.section ?? "",
            name: r.name ?? (r as { title?: string }).title ?? "",
            home: r.home ?? null,
            away: r.away ?? null,
          }))
        : [],
    },
    lineup: {
      home: mapTeamLineup(rawLineups?.home),
      away: mapTeamLineup(rawLineups?.away),
    },
    referee: typeof raw.referee === "string" ? raw.referee : null,
    venue:
      typeof raw.venue === "string"
        ? raw.venue
        : typeof (raw.venue as { name?: unknown })?.name === "string"
          ? (raw.venue as { name: string }).name
          : null,
    venueCity: typeof (raw.venue as { city?: unknown })?.city === "string" ? (raw.venue as { city: string }).city : null,
    venueCountry: typeof (raw.venue as { country?: unknown })?.country === "string" ? (raw.venue as { country: string }).country : null,
    venueCapacity: Number((raw.venue as { capacity?: unknown })?.capacity) || null,
    attendance: Number(raw.attendance) || null,
    h2h: {
      // worker sends {homeWins, draws, awayWins}; accept the array shape too
      summary: Array.isArray(rawH2H.summary)
        ? rawH2H.summary
        : rawH2H.summary && typeof rawH2H.summary === "object"
          ? [Number(rawH2H.summary.homeWins ?? 0), Number(rawH2H.summary.draws ?? 0), Number(rawH2H.summary.awayWins ?? 0)]
          : null,
      // past meetings only (a null score = unplayed fixture) — FotMob does the same
      matches: Array.isArray(rawH2H.matches)
        ? rawH2H.matches
            .filter((m) => m && m.home && m.away && m.score)
            .map((m) => ({
              utcTime: m.utcTime ?? "",
              home: m.home ?? "",
              away: m.away ?? "",
              homeId: Number(m.homeId) || null,
              awayId: Number(m.awayId) || null,
              score: m.score ?? "",
              league: m.league ?? "",
            }))
        : [],
    },
    cached: raw.cached === true,
  };
}

/**
 * Full detail for one FotMob match id. Fresh fetch only on worker cache miss;
 * the worker's KV does the real caching (live 60s / FT forever), we just keep
 * a copy for outage-fallback. `stale` in the return tells callers the payload
 * is the fallback copy (page should not claim "live").
 */
export async function getMatchDetail(
  fotmobId: number,
  opts?: { fresh?: boolean }
): Promise<{ detail: MatchDetail | null; stale: boolean }> {
  const key = `fotmob_detail:v1:${fotmobId}`;
  let lastError: unknown = null;

  if (DATA_BASE && DATA_TOKEN) {
    try {
      const res = await fetch(`${DATA_BASE}/match/${fotmobId}${opts?.fresh ? "?fresh=1" : ""}`, {
        headers: { "x-data-token": DATA_TOKEN },
        cache: "no-store",
      });
      if (res.ok) {
        const raw = (await res.json()) as Record<string, unknown>;
        const payload = normalizeDetail(raw);
        const box: CacheBox = { payload, fetchedAt: Date.now() };
        await writeCache(key, box);
        return { detail: payload, stale: false };
      }
      lastError = new Error(`data worker ${res.status}`);
    } catch (err) {
      lastError = err;
    }
  }

  if (!opts?.fresh) {
    const cached = await readCache(key);
    if (cached?.payload) return { detail: cached.payload, stale: Date.now() - cached.fetchedAt > 10 * 60 * 1000 };
  }
  if (lastError) console.error("getMatchDetail failed:", lastError instanceof Error ? lastError.message : lastError);
  return { detail: null, stale: false };
}

/**
 * Fuzzy lookup on the worker's day feed — used by the admin panel's
 * "find on FotMob" helper and (later) by autocreate to auto-link matches.
 * Same-day ±1 window on the worker side; exact team-name match wins.
 */
export async function findFotMobMatch(
  dateKey: string,
  home: string,
  away: string
): Promise<{ matchId: number; home: string; away: string; league: string; utcTime: string; state: string }[]> {
  if (!DATA_BASE || !DATA_TOKEN) return [];
  try {
    const res = await fetch(
      `${DATA_BASE}/find?date=${encodeURIComponent(dateKey)}&home=${encodeURIComponent(home)}&away=${encodeURIComponent(away)}`,
      { headers: { "x-data-token": DATA_TOKEN }, cache: "no-store" }
    );
    if (!res.ok) return [];
    const body = (await res.json()) as { results?: { matchId: number; home: string; away: string; league: string; utcTime: string; state: string }[] };
    return body.results ?? [];
  } catch {
    return [];
  }
}
