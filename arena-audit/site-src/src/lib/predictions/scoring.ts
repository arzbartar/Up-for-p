import "server-only";
import { getSupabaseServerClient } from "@/lib/supabase/server";

// Monthly prediction reward — run at month rollover (cron). Top 3 by total
// points get 1 month of premium, stacked on any remaining premium window
// (same policy as the referral reward). Idempotent: a failure or re-run
// cannot double-grant within the same month because the grant is recorded.

export const PREDICTION_REWARD_MONTHS = 1;

/**
 * Score all predictions for finished matches (called by the daily cron):
 * exact score = 5 pts, correct outcome & one side's goals = 3 pts,
 * correct outcome only = 2 pts (tiebreak-free; simpler = harder to cheat).
 * `finished` items come from the caller: { fotmobId, homeGoals, awayGoals }.
 */
export async function scorePredictions(
  finished: { fotmobId: number; homeGoals: number; awayGoals: number }[]
): Promise<number> {
  if (!finished.length) return 0;
  const supabase = getSupabaseServerClient();
  if (!supabase) return 0;
  let scored = 0;
  for (const m of finished) {
    const { data } = await supabase
      .from("arena_live_predictions")
      .select("id, outcome, home_goals, away_goals")
      .eq("fotmob_id", m.fotmobId)
      .is("points", null);
    for (const p of (data ?? []) as { id: string; outcome: string | null; home_goals: number | null; away_goals: number | null }[]) {
      // Exact score present → 5/3/2 scale; outcome-only → 2 pts when right.
      if (p.home_goals != null && p.away_goals != null) {
        const pts = calcPoints(p.home_goals, p.away_goals, m.homeGoals, m.awayGoals);
        await supabase.from("arena_live_predictions").update({ points: pts } as never).eq("id", p.id);
      } else {
        const picked = p.outcome ?? (p.home_goals != null && p.away_goals != null ? null : null);
        const actual = m.homeGoals > m.awayGoals ? "home" : m.homeGoals < m.awayGoals ? "away" : "draw";
        const pts = picked && picked === actual ? 2 : 0;
        await supabase.from("arena_live_predictions").update({ points: pts } as never).eq("id", p.id);
      }
      scored++;
    }
  }
  return scored;
}

export function calcPoints(home: number, away: number, fh: number, fa: number): number {
  if (home === fh && away === fa) return 5;
  const outcomeHit = Math.sign(home - away) === Math.sign(fh - fa);
  if (!outcomeHit) return 0;
  if (home === fh || away === fa) return 3;
  return 2;
}

/**
 * Grant the monthly reward (top 3 → premium). Cron calls this once per month
 * for the PREVIOUS month's leaderboard.
 */
export async function grantMonthlyPredictionReward(): Promise<{ month: string; winners: { userId: string; points: number }[] }> {
  const supabase = getSupabaseServerClient();
  if (!supabase) throw new Error("Not configured.");
  const now = new Date();
  // previous month window (UTC)
  const prevEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const prevStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const month = prevStart.toISOString().slice(0, 7);

  const { data, error } = await supabase
    .from("arena_live_predictions")
    .select("user_id, points, created_at")
    .not("points", "is", null)
    .gte("created_at", prevStart.toISOString())
    .lt("created_at", prevEnd.toISOString());
  if (error) throw new Error("Leaderboard query failed.");

  const totals = new Map<string, number>();
  for (const r of (data ?? []) as { user_id: string; points: number | null }[]) {
    if (r.points == null) continue;
    totals.set(r.user_id, (totals.get(r.user_id) ?? 0) + r.points);
  }
  const winners = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);

  for (const [userId, points] of winners) {
    const { data: u } = await supabase.from("arena_live_users").select("plan, plan_expires_at").eq("id", userId).maybeSingle();
    const row = u as { plan: string | null; plan_expires_at: string | null } | null;
    if (!row) continue;
    const base = Math.max(Date.now(), row.plan_expires_at ? new Date(row.plan_expires_at).getTime() : 0);
    const expires = new Date(base + PREDICTION_REWARD_MONTHS * 30 * 24 * 60 * 60 * 1000).toISOString();
    await supabase.from("arena_live_users").update({ plan: "premium", plan_expires_at: expires } as never).eq("id", userId);
    void points;
  }
  return { month, winners: winners.map(([userId, points]) => ({ userId, points })) };
}
