import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ days: [], top: [], total14: 0 });

    const since = new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 10);
    const { data, error } = await supabase
      .from("arena_live_page_views")
      .select("day, path, views")
      .gte("day", since);

    if (error) return NextResponse.json({ days: [], top: [], total14: 0 });
    const rows = (data ?? []) as { day: string; path: string; views: number }[];

    const byDay = new Map<string, number>();
    const byPath = new Map<string, number>();
    let total = 0;
    for (const r of rows) {
      byDay.set(r.day, (byDay.get(r.day) ?? 0) + r.views);
      byPath.set(r.path, (byPath.get(r.path) ?? 0) + r.views);
      total += r.views;
    }
    const days = [...byDay.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, views]) => ({ day, views }));
    const top = [...byPath.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([path, views]) => ({ path, views }));
    return NextResponse.json({ days, top, total14: total });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
