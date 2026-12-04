import { getSupabaseServerClient } from "@/lib/supabase/server";
import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Prediction Game — Monthly Leaderboard | Arena Live",
  description: "Predict football scores on Arena Live, earn points for exact scorelines and win a month of Premium — top 3 predictors every month.",
};

export const revalidate = 300;

type Row = { rank: number; name: string; points: number };

async function loadLeaderboard(): Promise<Row[]> {
  try {
    const supabase = getSupabaseServerClient();
    if (!supabase) return [];
    const now = new Date();
    const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
    const nextStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();
    const { data } = await supabase
      .from("arena_live_predictions")
      .select("user_id, points, created_at")
      .not("points", "is", null)
      .gte("created_at", monthStart)
      .lt("created_at", nextStart);
    const totals = new Map<string, number>();
    for (const r of (data ?? []) as { user_id: string; points: number | null; created_at: string }[]) {
      if (r.points == null) continue;
      totals.set(r.user_id, (totals.get(r.user_id) ?? 0) + r.points);
    }
    const top = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20);
    if (!top.length) return [];
    const { data: users } = await supabase.from("arena_live_users").select("id, username, display_name").in("id", top.map(([id]) => id));
    const names = new Map<string, string>();
    for (const u of (users ?? []) as { id: string; username: string; display_name: string | null }[]) {
      names.set(u.id, u.display_name || u.username);
    }
    return top.map(([id, points], i) => ({ rank: i + 1, name: names.get(id) ?? "Player", points }));
  } catch {
    return [];
  }
}

export default async function PredictionsPage() {
  const rows = await loadLeaderboard();
  const month = new Date().toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <div className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="font-display text-2xl text-mist-100">Prediction Game</h1>
      <p className="mt-2 text-sm leading-6 text-mist-500">
        Predict the exact score of any match on Arena Live before kickoff. Points are awarded when the match finishes:
        <strong className="text-mist-300"> exact score = 5 pts</strong>, correct outcome with one side&apos;s goals right = 3 pts,
        correct outcome only = 2 pts.{" "}
        <strong className="text-ion-400">Top 3 of each month win 1 month of Premium.</strong>
      </p>

      <h2 className="mt-8 font-display text-lg text-mist-100">{month} — Leaderboard</h2>
      {rows.length === 0 ? (
        <p className="mt-3 rounded-xl border border-void-700 bg-void-900/60 px-4 py-6 text-center text-sm text-mist-700">
          No scored predictions yet this month — be the first to predict! Open any upcoming match and pick the score.
        </p>
      ) : (
        <ol className="mt-3 space-y-2">
          {rows.map((r) => (
            <li
              key={r.rank}
              className={`flex items-center justify-between rounded-lg border px-4 py-2.5 text-sm ${
                r.rank <= 3 ? "border-ion-500/40 bg-ion-500/5" : "border-void-800 bg-void-900/60"
              }`}
            >
              <span className="flex items-center gap-3">
                <span className={`w-7 text-center font-bold ${r.rank <= 3 ? "text-ion-400" : "text-mist-700"}`}>{r.rank}</span>
                <span className="font-medium text-mist-100">{r.name}</span>
              </span>
              <span className="font-mono font-bold text-mist-300">{r.points} pts</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
