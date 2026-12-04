import { getSupabaseServerClient } from "@/lib/supabase/server";
import { effectiveMatchStatus } from "@/lib/utils/matchStatus";

// Shape shared between /api/matches and the server-rendered /matches page.
// Lives in its own module because Next.js route files may only export
// HTTP handlers + route config.
export type MatchRow = {
  id: string;
  title: string;
  format: "vs" | "event";
  home_team: string | null;
  away_team: string | null;
  competition: string | null;
  kickoff_at: string;
  status: "upcoming" | "live" | "ended";
  thumbnail_url: string | null;
};

// Server-side match list for the /matches page: crawlers must see the actual
// match content in the initial HTML, not a client-side skeleton — Google
// classified the JS-only version of /matches as a Soft 404.
export async function listMatchesForPage(): Promise<MatchRow[]> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("arena_live_matches")
    .select("id, title, format, home_team, away_team, competition, kickoff_at, status, thumbnail_url")
    .neq("status", "ended")
    .order("kickoff_at", { ascending: true })
    .limit(50);
  return ((data ?? []) as MatchRow[]).map((m) => ({
    ...m,
    status: effectiveMatchStatus(m.status, m.kickoff_at),
  }));
}
