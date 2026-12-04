import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

export async function GET(req: NextRequest) {
  const section = req.nextUrl.searchParams.get("section") === "channels" ? "channels" : "matches";
  try {
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ slides: [] });

    const { data, error } = await supabase
      .from("arena_live_slides")
      .select("id, image_url, link_url")
      .eq("is_active", true)
      .eq("section", section)
      .order("sort_order", { ascending: true })
      .limit(20);

    if (error) throw new Error("Could not load slides.");
    return NextResponse.json({ slides: data ?? [] });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
