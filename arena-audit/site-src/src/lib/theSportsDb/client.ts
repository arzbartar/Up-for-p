import "server-only";
import { getSupabaseServerClient } from "@/lib/supabase/server";

// Results data comes from two sources, chosen by reliability:
//   1. football-data.org (primary for club competitions) — solid free plan;
//      one request covers ALL competitions for a ~5-day window and our
//      Supabase cache keeps us far under its rate limit.
//   2. TheSportsDB free API (only for national-team tournaments + domestic
//      cups/supercups football-data.org's free plan doesn't cover).
// Every call is fail-safe: on provider failure or rate limit we serve stale
// cache, so the Results page never breaks with "rate limit hit".
const FD_BASE = "https://api.football-data.org/v4";
const FD_TOKEN = process.env.FOOTBALL_DATA_API_TOKEN;
const SDB_BASE = "https://www.thesportsdb.com/api/v1/json/123";
const SPORT = "Soccer";

// Top leagues + cups available on the football-data.org FREE plan.
export const FD_COMPETITIONS = (
  process.env.FOOTBALL_DATA_COMPETITIONS ?? "CL,PL,SA,PD,BL1,FL1,PPL,DED,EC,WC"
)
  .split(",")
  .map((c) => c.trim().toUpperCase())
  .filter(Boolean);

export const FD_NAMES: Record<string, string> = {
  WC: "FIFA World Cup",
  CL: "UEFA Champions League",
  BL1: "Bundesliga",
  DED: "Eredivisie",
  BSA: "Campeonato Brasileiro Série A",
  PD: "La Liga",
  FL1: "Ligue 1",
  ELC: "Championship",
  PPL: "Primeira Liga",
  EC: "European Championship",
  SA: "Serie A",
  PL: "Premier League",
};

// TheSportsDB league ids ONLY for competitions football-data.org's free plan
// does NOT cover — national-team tournaments, domestic cups and supercups.
export const SDB_LEAGUES: { id: string; name: string }[] = [
  // National-team tournaments & friendlies
  { id: "4490", name: "UEFA Nations League" },
  { id: "4499", name: "Copa América" },
  { id: "4429", name: "FIFA World Cup" },
  { id: "4562", name: "International Friendlies" },
  { id: "4569", name: "Club Friendlies" },
  // Domestic cups
  { id: "4482", name: "FA Cup" },
  { id: "4570", name: "EFL Cup" },
  { id: "4483", name: "Copa del Rey" },
  { id: "4506", name: "Coppa Italia" },
  { id: "4485", name: "DFB-Pokal" },
  { id: "4484", name: "Coupe de France" },
  { id: "4510", name: "Taça de Portugal" },
  { id: "4509", name: "Taça da Liga" },
  { id: "4902", name: "KNVB Cup" },
  { id: "5649", name: "King Cup" },
  // Domestic supercups
  { id: "4571", name: "Community Shield" },
  { id: "4511", name: "Supercopa de España" },
  { id: "4507", name: "Supercoppa Italiana" },
  { id: "4903", name: "German Super Cup" },
  { id: "4901", name: "Trophée des Champions" },
  { id: "5924", name: "Supertaça Cândido de Oliveira" },
  { id: "5650", name: "Saudi Super Cup" },
];

const DAY_TTL_SECONDS = 180; // 3 minutes — scores change during live play
const DAY_STALE_MAX_SECONDS = 86_400; // stale day data beats an error, up to 1 day
const TABLE_TTL_SECONDS = 900; // 15 minutes — tables move much slower
const TABLE_STALE_MAX_SECONDS = 7 * 86_400;

const SDB_DAY_TTL_SECONDS = 600; // SDB covers lower-priority extras — cache longer
const SDB_DAY_STALE_MAX_SECONDS = 3 * 86_400;

// ---------------- cache layer (Supabase, stale-fallback) ----------------

async function readCache(key: string): Promise<{ payload: unknown; fetchedAt: number } | null> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return null;

  const { data } = await supabase
    .from("arena_live_fd_cache")
    .select("payload, fetched_at")
    .eq("cache_key", key)
    .maybeSingle();

  const row = data as { payload: unknown; fetched_at: string } | null;
  if (!row) return null;
  return { payload: row.payload, fetchedAt: new Date(row.fetched_at).getTime() };
}

async function writeCache(key: string, payload: unknown): Promise<void> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return;
  await supabase
    .from("arena_live_fd_cache")
    .upsert({ cache_key: key, payload, fetched_at: new Date().toISOString() } as never, { onConflict: "cache_key" });
}

/**
 * Cache-aside with stale-fallback: fresh cache → live fetch (then cache) →
 * on ANY failure serve stale cache within the max-stale window → rethrow only
 * if we have nothing at all. This is why the page never shows "rate limit".
 */
async function withCache<T>(
  key: string,
  ttlSeconds: number,
  staleMaxSeconds: number,
  fetcher: () => Promise<T>
): Promise<{ data: T; stale: boolean }> {
  const cached = await readCache(key);
  if (cached?.payload && Date.now() - cached.fetchedAt < ttlSeconds * 1000) {
    return { data: cached.payload as T, stale: false };
  }
  try {
    const data = await fetcher();
    await writeCache(key, data);
    return { data, stale: false };
  } catch (err) {
    if (cached?.payload && Date.now() - cached.fetchedAt < staleMaxSeconds * 1000) {
      console.warn(`[results] serving stale cache for ${key}:`, err instanceof Error ? err.message : err);
      return { data: cached.payload as T, stale: true };
    }
    throw err;
  }
}

// ---------------- providers ----------------

async function fetchFd<T>(path: string): Promise<T> {
  if (!FD_TOKEN) throw new Error("football-data.org is not configured (FOOTBALL_DATA_API_TOKEN).");
  const res = await fetch(`${FD_BASE}${path}`, {
    headers: { "X-Auth-Token": FD_TOKEN },
    cache: "no-store",
  });
  if (res.status === 429) throw new Error("football-data.org rate limit was hit.");
  if (!res.ok) throw new Error(`football-data.org request failed (${res.status}).`);
  return (await res.json()) as T;
}

async function fetchSdb<T>(path: string): Promise<T> {
  const res = await fetch(`${SDB_BASE}${path}`, { cache: "no-store" });
  if (res.status === 429) throw new Error("TheSportsDB rate limit was hit.");
  if (!res.ok) throw new Error(`TheSportsDB request failed (${res.status}).`);
  return (await res.json()) as T;
}

// ---------------- football-data.org (primary — club competitions) ----------------

export interface FdMatch {
  id: number;
  utcDate: string;
  status: string;
  competition: { code: string; name: string; emblem: string | null };
  homeTeam: { id: number; name: string; shortName: string | null; crest: string | null };
  awayTeam: { id: number; name: string; shortName: string | null; crest: string | null };
  score: { fullTime: { home: number | null; away: number | null } };
}

export interface FdStanding {
  position: number;
  team: { id: number; name: string; shortName: string | null; crest: string | null };
  playedGames: number;
  won: number;
  draw: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
}

function fdWindow(): { dateFrom: string; dateTo: string } {
  const now = new Date();
  const from = new Date(now);
  from.setUTCDate(from.getUTCDate() - 1);
  const to = new Date(now);
  to.setUTCDate(to.getUTCDate() + 4);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return { dateFrom: iso(from), dateTo: iso(to) };
}

// ONE request covers all tracked competitions for a ~5-day window. With the
// 3-minute cache that's ≤ 20 requests/hour total, no matter the traffic.
export async function getFdFixturesWindow(): Promise<{ matches: FdMatch[] }> {
  const { dateFrom, dateTo } = fdWindow();
  const { data } = await withCache<{ matches: FdMatch[] }>(
    "fd_fixtures_window",
    DAY_TTL_SECONDS,
    DAY_STALE_MAX_SECONDS,
    () =>
      fetchFd<{ matches: FdMatch[] }>(
        `/matches?dateFrom=${dateFrom}&dateTo=${dateTo}&competitions=${FD_COMPETITIONS.join(",")}`
      )
  );
  return data;
}

export async function getFdStandings(
  code: string
): Promise<{ standings: { type: string; table: FdStanding[] }[] }> {
  const c = code.toUpperCase();
  if (!FD_COMPETITIONS.includes(c)) throw new Error("That competition isn't tracked.");
  const { data } = await withCache<{ standings: { type: string; table: FdStanding[] }[] }>(
    `fd_standings:${c}`,
    TABLE_TTL_SECONDS,
    TABLE_STALE_MAX_SECONDS,
    () => fetchFd(`/competitions/${c}/standings`)
  );
  return data;
}

// ---------------- TheSportsDB (secondary — national teams & cups) ----------------

export interface SdbEvent {
  idEvent: string;
  strLeague: string;
  idLeague: string;
  strLeagueBadge: string | null;
  strTimestamp: string | null;
  dateEvent: string;
  strTime: string | null;
  strHomeTeam: string;
  strAwayTeam: string;
  strHomeTeamBadge: string | null;
  strAwayTeamBadge: string | null;
  intHomeScore: string | null;
  intAwayScore: string | null;
  strStatus: string | null;
  strPostponed: string | null;
}

function toSdbEvent(e: Record<string, unknown>): SdbEvent {
  return {
    idEvent: String(e.idEvent ?? ""),
    strLeague: String(e.strLeague ?? ""),
    idLeague: String(e.idLeague ?? ""),
    strLeagueBadge: (e.strLeagueBadge as string | null) ?? null,
    strTimestamp: (e.strTimestamp as string | null) ?? null,
    dateEvent: String(e.dateEvent ?? ""),
    strTime: (e.strTime as string | null) ?? null,
    strHomeTeam: String(e.strHomeTeam ?? ""),
    strAwayTeam: String(e.strAwayTeam ?? ""),
    strHomeTeamBadge: (e.strHomeTeamBadge as string | null) ?? null,
    strAwayTeamBadge: (e.strAwayTeamBadge as string | null) ?? null,
    intHomeScore: (e.intHomeScore as string | null) ?? null,
    intAwayScore: (e.intAwayScore as string | null) ?? null,
    strStatus: (e.strStatus as string | null) ?? null,
    strPostponed: (e.strPostponed as string | null) ?? null,
  };
}

// National-team / cup events for one day. Fail-safe: returns [] on any
// failure so the Matches page always renders.
export async function getSdbDayExtras(dateKey: string): Promise<SdbEvent[]> {
  const trackedIds = new Set(SDB_LEAGUES.map((l) => l.id));
  try {
    const { data } = await withCache<{ events: SdbEvent[] }>(
      `sdb_day:${dateKey}`,
      SDB_DAY_TTL_SECONDS,
      SDB_DAY_STALE_MAX_SECONDS,
      async () => {
        const raw = await fetchSdb<{ events: Record<string, unknown>[] | null }>(
          `/eventsday.php?d=${dateKey}&s=${SPORT}`
        );
        const events = (raw.events ?? [])
          .filter((e) => trackedIds.has(String(e.idLeague)))
          .map(toSdbEvent);
        return { events };
      }
    );
    return data.events ?? [];
  } catch (err) {
    console.warn("[results] SDB day extras unavailable:", err instanceof Error ? err.message : err);
    return [];
  }
}

// "2025-2026" while we're in the second calendar year of the season.
export function currentSeason(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const startYear = now.getUTCMonth() + 1 >= 7 ? y : y - 1;
  return `${startYear}-${startYear + 1}`;
}
