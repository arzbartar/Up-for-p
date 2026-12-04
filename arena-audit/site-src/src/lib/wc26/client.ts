import "server-only";
import { getSupabaseServerClient } from "@/lib/supabase/server";

// Club football data — worldcup26.ir free livescore API (open-source, no key,
// no rate limit concerns; data is read from their MongoDB snapshots, never
// from an upstream provider at request time).
// Docs: https://worldcup26.ir/api-docs/
const BASE_URL = "https://worldcup26.ir";

// Club competitions we track, grouped for the UI (FotMob style).
export const TRACKED_LEAGUES: { slug: string; name: string; country: string }[] = [
  { slug: "eng.1", name: "Premier League", country: "England" },
  { slug: "eng.fa", name: "FA Cup", country: "England" },
  { slug: "eng.league_cup", name: "EFL Cup", country: "England" },
  { slug: "eng.charity", name: "Community Shield", country: "England" },
  { slug: "esp.1", name: "La Liga", country: "Spain" },
  { slug: "esp.copa_del_rey", name: "Copa del Rey", country: "Spain" },
  { slug: "esp.super_cup", name: "Supercopa", country: "Spain" },
  { slug: "ita.1", name: "Serie A", country: "Italy" },
  { slug: "ger.1", name: "Bundesliga", country: "Germany" },
  { slug: "fra.1", name: "Ligue 1", country: "France" },
  { slug: "por.1", name: "Primeira Liga", country: "Portugal" },
  { slug: "ned.1", name: "Eredivisie", country: "Netherlands" },
  { slug: "tur.1", name: "Süper Lig", country: "Türkiye" },
  { slug: "bel.1", name: "Pro League", country: "Belgium" },
  { slug: "sco.1", name: "Scottish Premiership", country: "Scotland" },
  { slug: "usa.1", name: "MLS", country: "USA" },
  { slug: "mex.1", name: "Liga MX", country: "Mexico" },
  { slug: "bra.1", name: "Brasileirão", country: "Brazil" },
  { slug: "arg.1", name: "Liga Profesional", country: "Argentina" },
  { slug: "ksa.1", name: "Saudi Pro League", country: "Saudi Arabia" },
];

const KNOWN_SLUGS = new Set(TRACKED_LEAGUES.map((l) => l.slug));

const DAY_TTL_SECONDS = 120; // 2 minutes — scores change during live play
const DAY_STALE_MAX_SECONDS = 86_400; // stale day beats an error page
const TABLE_TTL_SECONDS = 900; // 15 minutes — tables move much slower
const TABLE_STALE_MAX_SECONDS = 7 * 86_400;

// ---------------- cache (Supabase, stale-fallback) ----------------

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
 * Cache-aside with stale-fallback: fresh cache → live fetch → on any failure
 * serve stale cache within the max-stale window → rethrow only if nothing.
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

async function fetchWc26<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, { cache: "no-store" });
  if (res.status === 429) throw new Error("worldcup26.ir rate limit was hit.");
  if (!res.ok) throw new Error(`worldcup26.ir request failed (${res.status}).`);
  return (await res.json()) as T;
}

// ---------------- types ----------------

export interface Wc26Team {
  id: string;
  displayName: string;
  shortDisplayName?: string;
  abbreviation?: string;
  logo: string;
  color?: string;
  alternateColor?: string;
}

export interface Wc26Event {
  id: string;
  date: string;
  shortName: string;
  competitions: {
    date: string;
    status: {
      displayClock?: string;
      type: { state: "pre" | "in" | "post"; completed: boolean; description: string; shortDetail: string };
    };
    venue?: { fullName: string } | null;
    competitors: (Wc26Team & { homeAway: "home" | "away"; score: string; winner?: boolean; form?: string })[];
  }[];
}

// ---------------- API surface ----------------

export interface LeagueWithEvents {
  slug: string;
  name: string;
  country: string;
  events: Wc26Event[];
}

// Fixtures + results for one date across ALL tracked leagues. A single loop
// of requests per day-key; every result (including empty days) is cached.
export async function getDayMatches(dateKey: string): Promise<LeagueWithEvents[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) throw new Error("Invalid date.");
  const cacheKey = `wc26_day:${dateKey}`;

  const { data } = await withCache<{ leagues: LeagueWithEvents[] }>(
    cacheKey,
    DAY_TTL_SECONDS,
    DAY_STALE_MAX_SECONDS,
    async () => {
      // The API works in UTC dates, but users live in their own timezone —
      // a 2026-10-02 00:30 local kickoff is 2026-10-01T20:00Z. So fetch a
      // ±1-day UTC window and let the client filter by ITS local date.
      const d = new Date(dateKey + "T00:00:00Z");
      const from = new Date(d.getTime() - 86_400_000).toISOString().slice(0, 10).replaceAll("-", "");
      const to = new Date(d.getTime() + 86_400_000).toISOString().slice(0, 10).replaceAll("-", "");
      const results = await Promise.allSettled(
        TRACKED_LEAGUES.map(async (league) => {
          const raw = await fetchWc26<{ events?: Wc26Event[] }>(
            `/get/soccer/${league.slug}/fixtures?from=${from}&to=${to}`
          );
          return {
            slug: league.slug,
            name: league.name,
            country: league.country,
            events: raw.events ?? [],
          };
        })
      );
      const leagues = results
        .filter((r): r is PromiseFulfilledResult<LeagueWithEvents> => r.status === "fulfilled")
        .map((r) => r.value)
        .filter((l) => l.events.length > 0);
      return { leagues };
    }
  );
  return data.leagues;
}

export interface Wc26StandingEntry {
  team: Wc26Team;
  stats: Record<string, string>; // gamesPlayed, wins, ties, losses, pointsFor, pointsAgainst, pointDifferential, points, rank, ppg
  note?: { color?: string; description?: string } | null;
}

export interface Wc26Standings {
  slug: string;
  name: string;
  entries: Wc26StandingEntry[];
}

export async function getLeagueStandings(slug: string): Promise<Wc26Standings> {
  if (!KNOWN_SLUGS.has(slug)) throw new Error("That competition isn't tracked.");
  const { data } = await withCache<Wc26Standings>(
    `wc26_standings:${slug}`,
    TABLE_TTL_SECONDS,
    TABLE_STALE_MAX_SECONDS,
    async () => {
      const raw = await fetchWc26<{
        name?: string;
        children: { name?: string; standings?: { entries?: { team: Wc26Team; stats: { name: string; displayValue: string }[] }[] } }[];
      }>(`/get/soccer/${slug}/standings`);
      const group =
        raw.children?.find((c) => c.standings?.entries?.length) ?? raw.children?.[0];
      const entries = (group?.standings?.entries ?? []).map((e) => {
        const stats: Record<string, string> = {};
        for (const s of e.stats) stats[s.name] = s.displayValue;
        return { team: e.team, stats };
      });
      return { slug, name: group?.name ?? raw.name ?? slug, entries };
    }
  );
  return data;
}

export function isTrackedSlug(slug: string): boolean {
  return KNOWN_SLUGS.has(slug);
}

// Standings only make sense for leagues — cups/super cups have no table.
const NO_STANDINGS = new Set(
  TRACKED_LEAGUES.filter((l) => !l.slug.endsWith(".1")).map((l) => l.slug)
);

export function hasStandings(slug: string): boolean {
  return !NO_STANDINGS.has(slug);
}

export function trackedLeaguesWithStandings() {
  return TRACKED_LEAGUES.filter((l) => hasStandings(l.slug));
}
