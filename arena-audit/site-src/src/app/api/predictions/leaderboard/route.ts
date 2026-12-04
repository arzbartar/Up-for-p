import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

// Monthly prediction leaderboard — top 20 by total points for the current
// UTC month. Only finished & scored predictions count.

export async function GET() {
  try {
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const month = new Date().toISOString().slice(0, 7); // YYYY-MM (UTC)
    const monthStart = `${month}-01T00:00:00.000Z`;
    const nextMonth = month === "12" ? `${Number(month.slice(0, 4)) + 1}-01-01T00:00:00.000Z` : `${month.slice(0, 4)}-${String(Number(month.slice(5, 7)) + 1).padStart(2, "0")}-01T00:00:00.000Z`;

    const { data, error } = await supabase
      .from("arena_live_predictions")
      .select("user_id, points, created_at")
      .not("points", "is", null)
      .gte("created_at", monthStart)
      .lt("created_at", nextMonth);
    if (error) throw new Error("Could not load leaderboard.");

    const rows = (data ?? []) as { user_id: string; points: number | null; created_at: string }[];
    const totals = new Map<string, number>();
    for (const r of rows) {
      if (r.points == null) continue;
      totals.set(r.user_id, (totals.get(r.user_id) ?? 0) + r.points);
    }

    const top = [...totals.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20);
    const ids = top.map(([id]) => id);
    let names: Record<string, string> = {};
    if (ids.length) {
      const { data: users } = await supabase
        .from("arena_live_users")
        .select("id, username, display_name")
        .in("id", ids);
      for (const u of (users ?? []) as { id: string; username: string; display_name: string | null }[]) {
        names[u.id] = u.display_name || u.username;
      }
    }

    return NextResponse.json({
      month,
      leaderboard: top.map(([id, points], i) => ({ rank: i + 1, userId: id, name: names[id] ?? "Player", points })),
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
