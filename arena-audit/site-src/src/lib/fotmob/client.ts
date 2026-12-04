import "server-only";
import { getSupabaseServerClient } from "@/lib/supabase/server";

// Football data — thin client for the Arena Data Worker
// (separate CF account, URL in DATA_WORKER_URL).
//
// The data worker owns ALL FotMob logic: 3-step resolution chain
// (proxy → direct → r.jina.ai), KV caching with state-aware TTLs
// (fixtures 24h, live 2min, standings 6h, finished matches ~forever)
// and stale-fallback. This file just calls it — the site worker stays
// light on CPU (fixes the 1102 crashes).
//
// Supabase keeps a second-layer cache here: if the data worker is
// unreachable, the site still serves the last known-good payload.
// Env vars (wrangler.toml / dashboard):
//   DATA_WORKER_URL   — plaintext, set in wrangler.toml [vars]
//   DATA_WORKER_TOKEN — Secret type, dashboard only (never in the repo)

const DATA_BASE = process.env.DATA_WORKER_URL?.replace(/\/$/, "");
const DATA_TOKEN = process.env.DATA_WORKER_TOKEN;

// ---------------- Supabase second-layer cache ----------------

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

// TTLs here mirror the data worker's; Supabase is only the fallback layer.
const FIXTURES_TTL = 24 * 3600;
const LIVE_TTL = 120;
const STANDINGS_TTL = 6 * 3600;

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

// ---------------- data worker client ----------------

async function dataWorkerFetch<T>(path: string): Promise<T> {
  if (!DATA_BASE || !DATA_TOKEN) {
    throw new Error("Data worker is not configured (DATA_WORKER_URL / DATA_WORKER_TOKEN).");
  }
  const res = await fetch(`${DATA_BASE}${path}`, {
    cache: "no-store",
    headers: { Accept: "application/json", "x-data-token": DATA_TOKEN },
  });
  if (!res.ok) {
    throw new Error(`Data worker request failed (${res.status}).`);
  }
  return (await res.json()) as T;
}

// ---------------- tracked competitions (mirror of the worker's list) ----------------

export interface TrackedComp {
  id: number; // FotMob primaryId (group key in the matches feed)
  name: string;
  country: string;
  tier?: string; // tier label for multi-division comps (Nations League A/B/C/D)
  format: "league" | "groups+ko" | "knockout";
  // league    → single table (domestic leagues, UCL/UEL/UECL league phase)
  // groups+ko → grouped tables + knockout bracket (Copa América, Club WC)
  // knockout  → bracket only, no table (cups, super cups)
}

// primaryId is what groups matches in the matches feed; leagueId differs per
// cup stage/group, primaryId stays stable per competition.
export const TRACKED_COMPS: TrackedComp[] = [
  // Domestic leagues — single table
  { id: 47, name: "Premier League", country: "England", format: "league" },
  { id: 87, name: "LaLiga", country: "Spain", format: "league" },
  { id: 55, name: "Serie A", country: "Italy", format: "league" },
  { id: 54, name: "Bundesliga", country: "Germany", format: "league" },
  { id: 53, name: "Ligue 1", country: "France", format: "league" },
  { id: 61, name: "Liga Portugal", country: "Portugal", format: "league" },
  { id: 57, name: "Eredivisie", country: "Netherlands", format: "league" },
  { id: 71, name: "Süper Lig", country: "Türkiye", format: "league" },
  { id: 40, name: "Pro League", country: "Belgium", format: "league" },
  { id: 64, name: "Scottish Premiership", country: "Scotland", format: "league" },
  { id: 268, name: "Brasileirão", country: "Brazil", format: "league" },
  { id: 112, name: "Liga Profesional", country: "Argentina", format: "league" },
  { id: 536, name: "Saudi Pro League", country: "Saudi Arabia", format: "league" },
  // Women's football
  { id: 9375, name: "Women's Champions League", country: "Europe", format: "league" },
  { id: 10651, name: "Copa de la Reina (W)", country: "Spain", format: "knockout" },
  { id: 9500, name: "WE League", country: "Japan", format: "league" },
  // Youth football
  { id: 306, name: "World Cup U17", country: "International", format: "groups+ko" },
  // League phase table + knockout rounds later (rounds arrive via fixtures feed)
  { id: 42, name: "Champions League", country: "Europe", format: "league" },
  { id: 73, name: "Europa League", country: "Europe", format: "league" },
  { id: 10216, name: "Conference League", country: "Europe", format: "league" },
  // Group tables + knockout bracket
  { id: 78, name: "FIFA Club World Cup", country: "World", format: "groups+ko" },
  { id: 44, name: "Copa América", country: "International", format: "groups+ko" },
  { id: 130, name: "MLS", country: "USA", format: "groups+ko" }, // East/West tables + playoffs
  // Group tables only (playoff is a separate comp in FotMob's data).
  { id: 9806, name: "UEFA Nations League", country: "International", format: "groups+ko", tier: "A" },
  { id: 9807, name: "UEFA Nations League", country: "International", format: "groups+ko", tier: "B" },
  { id: 9808, name: "UEFA Nations League", country: "International", format: "groups+ko", tier: "C" },
  { id: 9809, name: "UEFA Nations League", country: "International", format: "groups+ko", tier: "D" },
  { id: 77, name: "World Cup", country: "International", format: "groups+ko" },
  // Knockout only — no table
  { id: 132, name: "FA Cup", country: "England", format: "knockout" },
  { id: 133, name: "EFL Cup", country: "England", format: "knockout" },
  { id: 247, name: "Community Shield", country: "England", format: "knockout" },
  { id: 138, name: "Copa del Rey", country: "Spain", format: "knockout" },
  { id: 139, name: "Supercopa de España", country: "Spain", format: "knockout" },
  { id: 141, name: "Coppa Italia", country: "Italy", format: "knockout" },
  { id: 222, name: "Supercoppa", country: "Italy", format: "knockout" },
  { id: 209, name: "DFB Pokal", country: "Germany", format: "knockout" },
  { id: 134, name: "Coupe de France", country: "France", format: "knockout" },
  { id: 235, name: "KNVB Cup", country: "Netherlands", format: "knockout" },
  { id: 114, name: "International Friendlies", country: "International", format: "knockout" },
];

const TRACKED_BY_ID = new Map(TRACKED_COMPS.map((c) => [c.id, c]));

// popularity order for UI sorting (mirrors the worker)
const PRIORITY: number[] = [
  47, 87, 55, 54, 53, 61, 57, 42, 73, 10216, 78, 114, 9806, 9807, 9808, 9809, 44, 77,
  306, 9375,
  130, 536, 268, 112, 230, 71, 40, 64,
  132, 133, 247, 138, 139, 141, 222, 209, 134, 235,
  10651, 9500,
];

function priorityOf(primaryId: number): number {
  const idx = PRIORITY.indexOf(primaryId);
  return idx === -1 ? 999 : idx;
}

export function teamLogoUrl(teamId: number): string {
  return `https://images.fotmob.com/image_resources/logo/teamlogo/${teamId}.png`;
}

export function leagueLogoUrl(leagueId: number): string {
  return `https://images.fotmob.com/image_resources/logo/leaguelogo/${leagueId}.png`;
}

// ---------------- types (data worker response shapes) ----------------

export interface LiveMatch {
  id: number;
  utcTime: string;
  home: { id: number; name: string; shortName: string; score: number | null };
  away: { id: number; name: string; shortName: string; score: number | null };
  state: "pre" | "in" | "post";
  statusText: string;
}

export interface LiveCompFeed {
  primaryId: number;
  leagueId: number;
  name: string; // display name — includes tier, e.g. "UEFA Nations League A"
  country: string;
  format: TrackedComp["format"];
  matches: LiveMatch[];
}

export interface TableRow {
  pos: number;
  team: { id: number; name: string; shortName: string; logo: string };
  played: number;
  wins: number;
  draws: number;
  losses: number;
  gd: string;
  pts: number;
  qualColor: string | null;
}

export interface BracketPairing {
  home: { id: number; name: string; shortName: string; logo: string; score: number | null } | null;
  away: { id: number; name: string; shortName: string; logo: string; score: number | null } | null;
  matchId: number | null;
  utcTime: string | null;
  statusText: string;
}

export interface BracketRound {
  stage: string;
  pairings: BracketPairing[];
}

export interface StandingsResult {
  compId: number;
  name: string;
  format: TrackedComp["format"];
  legend: { title: string; color: string }[];
  groups: { groupName: string | null; rows: TableRow[] }[];
  playoff: BracketRound[];
}

// The worker returns trimmed rows (flat fields); re-shape to the UI types.
interface WorkerRow {
  pos: number; id: number; name: string; shortName: string;
  played: number; wins: number; draws: number; losses: number;
  gd: string; pts: number; color: string | null;
}
interface WorkerBracketPairing {
  home: string | null; homeId: number | null;
  away: string | null; awayId: number | null;
  matchId: number | null; utcTime: string | null; status: string;
}
function mapWorkerRow(r: WorkerRow): TableRow {
  return {
    pos: r.pos,
    team: { id: r.id, name: r.name, shortName: r.shortName, logo: teamLogoUrl(r.id) },
    played: r.played, wins: r.wins, draws: r.draws, losses: r.losses,
    gd: r.gd, pts: r.pts, qualColor: r.color,
  };
}
function mapWorkerBracket(rounds: { stage: string; pairings: WorkerBracketPairing[] }[]): BracketRound[] {
  return rounds.map((round) => ({
    stage: round.stage,
    pairings: round.pairings.map((p) => {
      const homeId = p.homeId ?? 0;
      const awayId = p.awayId ?? 0;
      const hasTeams = homeId > 0 && awayId > 0;
      return {
        home: hasTeams && p.home
          ? { id: homeId, name: p.home, shortName: p.home, logo: teamLogoUrl(homeId), score: null as number | null }
          : null,
        away: hasTeams && p.away
          ? { id: awayId, name: p.away, shortName: p.away, logo: teamLogoUrl(awayId), score: null as number | null }
          : null,
        matchId: p.matchId,
        utcTime: p.utcTime,
        statusText: p.status,
      };
    }),
  }));
}

// ---------------- public API (same signatures as before) ----------------

function sortByPopularity(comps: LiveCompFeed[]): LiveCompFeed[] {
  return [...comps].sort((a, b) => {
    const aLive = a.matches.some((m) => m.state === "in") ? 0 : 1;
    const bLive = b.matches.some((m) => m.state === "in") ? 0 : 1;
    if (aLive !== bLive) return aLive - bLive;
    return priorityOf(a.primaryId) - priorityOf(b.primaryId);
  });
}

/**
 * Fixtures (schedule) for one day across ALL tracked competitions — the
 * 24-hour-cached path. Cached as `fotmob_fixtures:v2:<date>`; the ±1-day UTC
 * merge means a 00:30 local kickoff is never lost.
 */
export async function getDayFixtures(dateKey: string): Promise<{ comps: LiveCompFeed[] }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) throw new Error("Invalid date.");
  const cacheKey = `fotmob_fixtures:v2:${dateKey}`;

  const { data } = await withCache<{ comps: LiveCompFeed[] }>(
    cacheKey,
    FIXTURES_TTL,
    4 * 86_400,
    async () => {
      const res = await dataWorkerFetch<{ comps: LiveCompFeed[] }>(`/matches?date=${dateKey.replaceAll("-", "")}`);
      return { comps: sortByPopularity(res.comps ?? []) };
    }
  );
  return data;
}

/**
 * Fresh scores for one day — 2-minute cache (worker live=1 path).
 */
export async function getDayMatches(dateKey: string): Promise<{ comps: LiveCompFeed[] }> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) throw new Error("Invalid date.");
  const cacheKey = `fotmob_live:v2:${dateKey}`;

  const { data } = await withCache<{ comps: LiveCompFeed[] }>(
    cacheKey,
    LIVE_TTL,
    86_400,
    async () => {
      const res = await dataWorkerFetch<{ comps: LiveCompFeed[] }>(`/matches?date=${dateKey.replaceAll("-", "")}&live=1`);
      return { comps: sortByPopularity(res.comps ?? []) };
    }
  );
  return data;
}

/**
 * Full standings payload for one competition: single table, grouped tables,
 * and/or knockout bracket — depends on the competition's real format.
 */
export async function getLeagueStandings(compId: number): Promise<StandingsResult> {
  const comp = TRACKED_BY_ID.get(compId);
  if (!comp) throw new Error("That competition isn't tracked.");
  const cacheKey = `fotmob_standings:v2:${compId}`;

  const { data } = await withCache<StandingsResult>(
    cacheKey,
    STANDINGS_TTL,
    14 * 86_400,
    async () => {
      const res = await dataWorkerFetch<{
        compId: number; name: string; format: TrackedComp["format"];
        groups: { group: string | null; rows: WorkerRow[] }[];
        playoff: { stage: string; pairings: WorkerBracketPairing[] }[];
      }>(`/standings?comp=${compId}`);

      const groups = (res.groups ?? []).map((g) => ({
        groupName: g.group,
        rows: (g.rows ?? []).map(mapWorkerRow),
      }));
      const playoff = mapWorkerBracket(res.playoff ?? []).filter((r) => r.pairings.length > 0);

      if (groups.length === 0 && playoff.length === 0) {
        throw new Error("No standings or bracket data available for this competition.");
      }

      return {
        compId,
        name: res.name || comp.name,
        format: res.format || comp.format,
        legend: [],
        groups,
        playoff,
      };
    }
  );
  return data;
}

export function isTrackedComp(compId: number): boolean {
  return TRACKED_BY_ID.has(compId);
}

export function trackedCompetitions(): TrackedComp[] {
  return TRACKED_COMPS;
}

// Standings picker: everything except pure friendly/knockout one-offs.
export function compsForStandings(): TrackedComp[] {
  return TRACKED_COMPS.filter((c) => c.format !== "knockout" || c.id === 132 || c.id === 133);
}
