import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

export async function GET() {
  try {
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ channels: [] });

    // App-only channels (show_on_site=false) are included on the site list so
    // the 18+ section as "available only on the app" instead of playing.
    const { data, error } = await supabase
      .from("arena_live_channels")
      .select("id, name, category, logo_url, show_on_site")
      .eq("is_active", true)
      .order("category", { ascending: true })
      .order("sort_order", { ascending: true });

    if (error) throw new Error("Could not load channels.");
    return NextResponse.json({ channels: data ?? [] });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
