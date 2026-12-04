import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

// Prediction game — one exact-scoreline guess per user per match. Predictions
// may be submitted or changed any time before kickoff; after kickoff they are
// locked. Scoring happens in the cron scorer once the match is finished.

const OUTCOMES = new Set(["home", "draw", "away"]);

function parseScore(raw: unknown): { home: number; away: number } | null {
  const h = Number((raw as { homeGoals?: unknown })?.homeGoals);
  const a = Number((raw as { awayGoals?: unknown })?.awayGoals);
  if (!Number.isInteger(h) || !Number.isInteger(a) || h < 0 || h > 15 || a < 0 || a > 15) return null;
  return { home: h, away: a };
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ fotmobId: string }> }) {
  try {
    const { fotmobId } = await params;
    const fid = Number(fotmobId);
    if (!Number.isInteger(fid) || fid <= 0) return NextResponse.json({ error: "Bad match id." }, { status: 400 });
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const auth = await requireUser(req).catch(() => ({ error: null as NextResponse | null, session: null as { userId: string } | null }));
    const myUserId = "session" in auth && auth.session ? auth.session.userId : null;

    const { count } = await supabase
      .from("arena_live_predictions")
      .select("id", { count: "exact", head: true })
      .eq("fotmob_id", fid);

    let mine: { outcome: string | null; homeGoals: number | null; awayGoals: number | null } | null = null;
    if (myUserId) {
      const { data } = await supabase
        .from("arena_live_predictions")
        .select("outcome, home_goals, away_goals")
        .eq("fotmob_id", fid)
        .eq("user_id", myUserId)
        .maybeSingle();
      const row = data as { outcome: string | null; home_goals: number | null; away_goals: number | null } | null;
      if (row) mine = { outcome: row.outcome, homeGoals: row.home_goals, awayGoals: row.away_goals };
    }

    return NextResponse.json({ total: count ?? 0, mine });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ fotmobId: string }> }) {
  try {
    const auth = await requireUser(req);
    if (auth.error) return auth.error;

    const { fotmobId } = await params;
    const fid = Number(fotmobId);
    if (!Number.isInteger(fid) || fid <= 0) return NextResponse.json({ error: "Bad match id." }, { status: 400 });

    const body = (await req.json().catch(() => null)) as { outcome?: unknown; homeGoals?: unknown; awayGoals?: unknown; kickoff?: string } | null;
    if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    const outcome = typeof body.outcome === "string" && OUTCOMES.has(body.outcome) ? body.outcome : null;
    const score = parseScore(body);
    if (!outcome && !score) {
      return NextResponse.json({ error: "Pick an outcome or enter a valid score." }, { status: 400 });
    }
    // When an exact score is given, derive the outcome from it.
    const effOutcome = score ? (score.home > score.away ? "home" : score.home < score.away ? "away" : "draw") : outcome!;

    // Lock at kickoff when the client passes it (defensive: if absent, accept —
    // the scorer only rewards predictions created before kickoff anyway).
    if (body?.kickoff) {
      const ko = new Date(body.kickoff).getTime();
      if (Number.isFinite(ko) && Date.now() > ko) {
        return NextResponse.json({ error: "Predictions are locked after kickoff." }, { status: 409 });
      }
    }

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const { error } = await supabase
      .from("arena_live_predictions")
      .upsert(
        {
          fotmob_id: fid,
          user_id: auth.session.userId,
          outcome: effOutcome,
          home_goals: score ? score.home : null,
          away_goals: score ? score.away : null,
          points: null,
          updated_at: new Date().toISOString(),
        } as never,
        { onConflict: "fotmob_id,user_id" }
      );
    if (error) throw new Error("Could not save prediction.");

    return NextResponse.json({ saved: true, outcome: effOutcome, homeGoals: score?.home ?? null, awayGoals: score?.away ?? null });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
