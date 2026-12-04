import "server-only";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { effectiveMatchStatus } from "@/lib/utils/matchStatus";

export interface MatchRow {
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
  meta_description: string | null;
  venue_name: string | null;
  venue_locality: string | null;
  venue_country: string | null;
  recap_video_url: string | null;
  thumbnail_url: string | null;

  app_only?: boolean | null;
  fotmob_id?: number | null;}

export async function getMatchRow(id: string): Promise<MatchRow | null> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return null;

  const { data } = await supabase
    .from("arena_live_matches")
    .select(
      "id, title, format, home_team, away_team, competition, kickoff_at, status, home_score, away_score, recap, meta_description, venue_name, venue_locality, venue_country, recap_video_url, thumbnail_url, app_only, fotmob_id"
    )
    .eq("id", id)
    .maybeSingle();

  if (!data) return null;
  const row = data as MatchRow;
  return { ...row, status: effectiveMatchStatus(row.status, row.kickoff_at) };
}

export function matchLabel(m: { format: "vs" | "event"; title: string; home_team: string | null; away_team: string | null }) {
  // Admins are asked to put full official names in Title (e.g. "Atlético
  // Madrid vs Real Madrid") and short names in home/away for compact UI —
  // this is used on SEO-facing surfaces (archive list/detail, metadata,
  // JSON-LD), so it should reflect the full name, not the short one.
  return m.title;
}
