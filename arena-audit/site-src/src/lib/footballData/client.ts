import "server-only";
import { getSupabaseServerClient } from "@/lib/supabase/server";

const BASE_URL = "https://api.football-data.org/v4";
const TOKEN = process.env.FOOTBALL_DATA_API_TOKEN;

// Top 5 leagues + Champions League by default — all available on the
// football-data.org free plan. Overridable via env if your plan covers a
// different set of competitions.
export const TRACKED_COMPETITIONS = (
  process.env.FOOTBALL_DATA_COMPETITIONS ?? "CL,BL1,DED,BSA,PD,FL1,ELC,PPL,SA,PL"
)
  .split(",")
  .map((c) => c.trim().toUpperCase())
  .filter(Boolean);

// Friendly names for the common free-tier competitions, so the UI doesn't
// have to make an extra API call (and burn rate-limit budget) just to
// label a button. Falls back to the raw code for anything not listed.
export const COMPETITION_NAMES: Record<string, string> = {
  WC: "FIFA World Cup",
  CL: "UEFA Champions League",
  BL1: "Bundesliga",
  DED: "Eredivisie",
  BSA: "Campeonato Brasileiro Série A",
  PD: "Primera Division",
  FL1: "Ligue 1",
  ELC: "Championship",
  PPL: "Primeira Liga",
  EC: "European Championship",
  SA: "Serie A",
  PL: "Premier League",
};

async function fetchFromFootballData(path: string): Promise<unknown> {
  if (!TOKEN) throw new Error("Results are not available — football-data.org is not configured.");

  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "X-Auth-Token": TOKEN },
  });

  if (res.status === 429) throw new Error("football-data.org rate limit was hit — try again shortly.");
  if (!res.ok) throw new Error(`football-data.org request failed (${res.status}).`);

  return res.json();
}

async function getCached(key: string, ttlSeconds: number): Promise<unknown | null> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return null;

  const { data } = await supabase
    .from("arena_live_fd_cache")
    .select("payload, fetched_at")
    .eq("cache_key", key)
    .maybeSingle();

  const row = data as { payload: unknown; fetched_at: string } | null;
  if (!row) return null;

  const ageSeconds = (Date.now() - new Date(row.fetched_at).getTime()) / 1000;
  if (ageSeconds > ttlSeconds) return null;

  return row.payload;
}

async function setCache(key: string, payload: unknown): Promise<void> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return;

  await supabase
    .from("arena_live_fd_cache")
    .upsert({ cache_key: key, payload, fetched_at: new Date().toISOString() } as never, { onConflict: "cache_key" });
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

// Yesterday through 3 days from now. dateTo is exclusive in the
// football-data.org API, so we go one extra day out to make sure all of
// "+3 days" is actually included.
function fixturesWindow(): { dateFrom: string; dateTo: string } {
  const now = new Date();
  const from = new Date(now);
  from.setUTCDate(from.getUTCDate() - 1);
  const to = new Date(now);
  to.setUTCDate(to.getUTCDate() + 4);
  return { dateFrom: isoDate(from), dateTo: isoDate(to) };
}

const FIXTURES_TTL_SECONDS = 180; // 3 minutes — scores change during live play
const STANDINGS_TTL_SECONDS = 900; // 15 minutes — tables move much slower

export async function getFixturesWindow(): Promise<unknown> {
  const cacheKey = "fixtures_window";
  const cached = await getCached(cacheKey, FIXTURES_TTL_SECONDS);
  if (cached) return cached;

  const { dateFrom, dateTo } = fixturesWindow();
  const data = await fetchFromFootballData(
    `/matches?dateFrom=${dateFrom}&dateTo=${dateTo}&competitions=${TRACKED_COMPETITIONS.join(",")}`
  );
  await setCache(cacheKey, data);
  return data;
}

export async function getStandings(competitionCode: string): Promise<unknown> {
  const code = competitionCode.toUpperCase();
  if (!TRACKED_COMPETITIONS.includes(code)) {
    throw new Error("That competition isn't tracked.");
  }

  const cacheKey = `standings:${code}`;
  const cached = await getCached(cacheKey, STANDINGS_TTL_SECONDS);
  if (cached) return cached;

  const data = await fetchFromFootballData(`/competitions/${code}/standings`);
  await setCache(cacheKey, data);
  return data;
}
