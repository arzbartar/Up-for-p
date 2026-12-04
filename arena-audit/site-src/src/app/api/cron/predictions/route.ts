import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";
import { scorePredictions, grantMonthlyPredictionReward } from "@/lib/predictions/scoring";
import { getMatchDetail } from "@/lib/fotmob/detail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * CRON — prediction scoring + monthly reward. Gated by CRON_SECRET.
 *
 * ?mode=score   → score unscored predictions for matches that have finished.
 *                 Which matches? Every fotmob_id with unscored predictions;
 *                 for each we ask the data worker for the final score and
 *                 only score when state is FT (finished).
 * ?mode=reward  → grant the monthly premium reward to the previous month's
 *                 top 3. Call once per month (e.g. on the 1st).
 */
export async function GET(req: NextRequest) {
  try {
    const expected = process.env.CRON_SECRET || "";
    if (!expected || (req.nextUrl.searchParams.get("key") ?? "") !== expected) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const mode = req.nextUrl.searchParams.get("mode") ?? "score";

    if (mode === "reward") {
      const result = await grantMonthlyPredictionReward();
      return NextResponse.json({ ok: true, mode, ...result });
    }

    // mode=score
    const { data: pending } = await supabase
      .from("arena_live_predictions")
      .select("fotmob_id")
      .is("points", null)
      .limit(500);
    const ids = [...new Set(((pending ?? []) as { fotmob_id: number }[]).map((r) => r.fotmob_id))];

    const finished: { fotmobId: number; homeGoals: number; awayGoals: number }[] = [];
    for (const fid of ids) {
      try {
        const { detail, stale } = await getMatchDetail(fid);
        if (!detail || stale) continue;
        const isFinished = detail.status === "Finished" || /ft|ended/i.test(detail.status ?? "");
        const hasScore = detail.home.score != null && detail.away.score != null;
        if (isFinished && hasScore) {
          finished.push({ fotmobId: fid, homeGoals: detail.home.score as number, awayGoals: detail.away.score as number });
        }
      } catch {
        // worker hiccup — retry next cron run
      }
    }

    const scored = await scorePredictions(finished);
    return NextResponse.json({ ok: true, mode: "score", checked: ids.length, scored });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
