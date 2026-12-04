import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * CRON: archive matches after they end.
 * We don't have real end times in the DB, so "ended" is approximated as
 * kickoff + 2h 45m — the worst realistic match: 90min + halftime + heavy
 * stoppage + 30min extra time + ET break + penalty shootout (~2h55m edge).
 * Better to archive 30min late than to kill a penalty shootout mid-play
 * (user: «موجب آزردگی کاربر نشه»). Idempotent and cheap (2 DB queries).
 * Gated by CRON_SECRET (same key as the other cron endpoints).
 */

const MATCH_WINDOW_MS = (2 * 60 + 45) * 60 * 1000;

export async function GET(req: NextRequest) {
  const expected = process.env.CRON_SECRET || "";
  if (!expected || (req.nextUrl.searchParams.get("key") ?? "") !== expected) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const supabase = getSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

  try {
    const cutoff = new Date(Date.now() - MATCH_WINDOW_MS).toISOString();
    const { data, error } = await supabase
      .from("arena_live_matches")
      .select("id, title, kickoff_at")
      .in("status", ["upcoming", "live"])
      .lt("kickoff_at", cutoff);
    if (error) throw new Error("db " + error.message);

    const archived: string[] = [];
    for (const m of (data ?? []) as { id: string; title: string; kickoff_at: string }[]) {
      const { error: upErr } = await supabase
        .from("arena_live_matches")
        .update({ status: "ended" } as never)
        .eq("id", m.id);
      if (!upErr) archived.push(`${m.title} (${m.kickoff_at})`);
    }
    return NextResponse.json({ ok: true, archived, count: archived.length });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
