import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

export async function GET(req: NextRequest) {
  try {
    const session = await getSession(req);
    if (!session) return NextResponse.json({ matchIds: [] });

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ matchIds: [] });

    const { data, error } = await supabase
      .from("arena_live_match_follows")
      .select("match_id")
      .eq("user_id", session.userId);

    if (error) throw new Error("Could not load follows.");

    const rows = (data ?? []) as { match_id: string }[];
    return NextResponse.json({ matchIds: rows.map((r) => r.match_id) });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
