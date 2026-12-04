import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";
import { effectiveMatchStatus } from "@/lib/utils/matchStatus";

export async function GET() {
  try {
    const supabase = getSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ matches: [] });
    }

    const { data, error } = await supabase
      .from("arena_live_matches")
      .select("id, title, format, home_team, away_team, competition, kickoff_at, status, thumbnail_url")
      // Ended matches move to /archive instead of cluttering the live/
      // upcoming list — keeps this page from confusing viewers with games
      // that already finished.
      .neq("status", "ended")
      .order("kickoff_at", { ascending: true })
      .limit(50);

    if (error) throw new Error("Could not load matches.");

    const matches = (data ?? []).map((row) => {
      const m = row as {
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
      return { ...m, status: effectiveMatchStatus(m.status, m.kickoff_at) };
    });

    return NextResponse.json({ matches }, {
      headers: {
        // List changes only on admin writes — let the CF edge serve repeat
        // hits without touching Supabase (egress saver).
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
      },
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
