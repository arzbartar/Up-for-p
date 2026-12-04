import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

const OK_PATH = /^\/[a-zA-Z0-9\-\/_]*$/;

export async function POST(req: NextRequest) {
  try {
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ ok: false });
    const body = (await req.json().catch(() => ({}))) as { path?: string };
    const path = typeof body.path === "string" ? body.path.slice(0, 200) : "/";
    if (!OK_PATH.test(path)) return NextResponse.json({ ok: false });

    const day = new Date().toISOString().slice(0, 10);
    // Atomic upsert-increment keyed by (day, path).
    const { error } = await supabase.rpc("bump_page_view" as never, {
      p_day: day,
      p_path: path,
    } as never);
    if (error) {
      // Fallback if the SQL function is missing: read-modify-write (rare race).
      const { data } = await supabase
        .from("arena_live_page_views")
        .select("views")
        .eq("day", day)
        .eq("path", path)
        .maybeSingle();
      const views = Number((data as { views?: number } | null)?.views ?? 0) + 1;
      await supabase
        .from("arena_live_page_views")
        .upsert({ day, path, views } as never);
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
