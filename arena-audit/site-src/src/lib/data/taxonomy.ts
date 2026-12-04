import "server-only";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { effectiveMatchStatus } from "@/lib/utils/matchStatus";
import { slugify } from "@/lib/utils/slug";

/**
 * Competition (league/cup) and team landing pages.
 *
 * There is no separate tags table on purpose: competitions and teams are
 * already structured fields on every match (competition, home_team,
 * away_team), so the "tags" are derived from them. That keeps the admin
 * workflow unchanged and avoids free-form tags drifting into duplicates
 * ("EPL" / "Premier League" / "premier league").
 *
 * Slugs are derived with slugify(); the original name is recovered by
 * scanning matches and picking the first name that slugifies to the slug.
 */

export interface TaxonomyMatch {
  id: string;
  title: string;
  format: "vs" | "event";
  home_team: string | null;
  away_team: string | null;
  competition: string | null;
  kickoff_at: string;
  status: "upcoming" | "live" | "ended";
  home_score: number | null;
  away_score: number | null;
  recap: string | null;
  thumbnail_url: string | null;
}

export interface TaxonomyEntry {
  slug: string;
  name: string;
  matchCount: number;
  lastKickoff: string;
}

const COLUMNS =
  "id, title, format, home_team, away_team, competition, kickoff_at, status, home_score, away_score, thumbnail_url";

// Plenty for a hand-curated schedule; raise (or move to an RPC with
// DISTINCT) if the matches table ever grows past this.
const SCAN_LIMIT = 5000;

// Egress saver: taxonomy scans pull ~1300 rows INCLUDING recap text (~2-3MB
// each scan). Pages call this constantly, so cache the full scan for 10 min —
// taxonomy lists (teams/competitions) change only when matches are edited.
let taxonomyCache: { at: number; rows: TaxonomyMatch[] } | null = null;
const TAXONOMY_CACHE_MS = 10 * 60_000;

async function scanMatches(): Promise<TaxonomyMatch[]> {
  if (taxonomyCache && Date.now() - taxonomyCache.at < TAXONOMY_CACHE_MS) return taxonomyCache.rows;
  const supabase = getSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("arena_live_matches")
    .select(COLUMNS)
    .order("kickoff_at", { ascending: false })
    .limit(SCAN_LIMIT);
  const rows = ((data ?? []) as TaxonomyMatch[]).map((m) => ({ ...m, status: effectiveMatchStatus(m.status, m.kickoff_at) }));
  taxonomyCache = { at: Date.now(), rows };
  return rows;
}

function teamsOf(m: TaxonomyMatch): string[] {
  if (m.format !== "vs") return [];
  return [m.home_team, m.away_team].filter((t): t is string => Boolean(t && t.trim()));
}

function collect(matches: TaxonomyMatch[], namesOf: (m: TaxonomyMatch) => string[]): TaxonomyEntry[] {
  const map = new Map<string, TaxonomyEntry>();
  for (const m of matches) {
    for (const raw of namesOf(m)) {
      const name = raw.trim();
      const slug = slugify(name);
      if (!slug || slug === "match") continue;
      const e = map.get(slug);
      if (e) {
        e.matchCount++;
        if (m.kickoff_at > e.lastKickoff) e.lastKickoff = m.kickoff_at;
      } else {
        map.set(slug, { slug, name, matchCount: 1, lastKickoff: m.kickoff_at });
      }
    }
  }
  return [...map.values()].sort((a, b) => b.matchCount - a.matchCount || a.name.localeCompare(b.name));
}

export async function listCompetitions(): Promise<TaxonomyEntry[]> {
  return collect(await scanMatches(), (m) => (m.competition ? [m.competition] : []));
}

export async function listTeams(): Promise<TaxonomyEntry[]> {
  return collect(await scanMatches(), teamsOf);
}

export interface TaxonomyPageData {
  name: string;
  upcoming: TaxonomyMatch[]; // live + upcoming, soonest first
  past: TaxonomyMatch[]; // ended, most recent first
  related: TaxonomyEntry[]; // teams in a competition, or competitions a team plays in
}

export async function getCompetitionPage(slug: string): Promise<TaxonomyPageData | null> {
  const all = await scanMatches();
  const matches = all.filter((m) => m.competition && slugify(m.competition) === slug);
  if (matches.length === 0) return null;
  return {
    name: matches[0].competition!.trim(),
    ...split(matches),
    related: collect(matches, teamsOf).slice(0, 40),
  };
}

export async function getTeamPage(slug: string): Promise<TaxonomyPageData | null> {
  const all = await scanMatches();
  const matches = all.filter((m) => teamsOf(m).some((t) => slugify(t) === slug));
  if (matches.length === 0) return null;
  const name = teamsOf(matches[0]).find((t) => slugify(t) === slug)!.trim();
  return {
    name,
    ...split(matches),
    related: collect(matches, (m) => (m.competition ? [m.competition] : [])),
  };
}

function split(matches: TaxonomyMatch[]) {
  const upcoming = matches
    .filter((m) => m.status !== "ended")
    .sort((a, b) => a.kickoff_at.localeCompare(b.kickoff_at));
  const past = matches.filter((m) => m.status === "ended").slice(0, 30);
  return { upcoming, past };
}
