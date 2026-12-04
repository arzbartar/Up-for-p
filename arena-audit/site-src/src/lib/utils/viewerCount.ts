import type { SupabaseClient } from "@supabase/supabase-js";

// Kept in sync with the window used by the heartbeat endpoint at
// /api/matches/[id]/presence.
export const PRESENCE_WINDOW_SECONDS = 30;

export async function getViewerCount(supabase: SupabaseClient, matchId: string): Promise<number> {
  const cutoff = new Date(Date.now() - PRESENCE_WINDOW_SECONDS * 1000).toISOString();
  const { count } = await supabase
    .from("arena_live_match_presence")
    .select("user_id", { count: "exact", head: true })
    .eq("match_id", matchId)
    .gte("last_seen", cutoff);
  return count ?? 0;
}
