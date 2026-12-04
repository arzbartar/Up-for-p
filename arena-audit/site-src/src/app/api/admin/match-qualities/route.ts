import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

/**
 * Admin CRUD for per-match quality variants (app master playlist).
 * GET    ?matchId=                → list entries for one match
 * POST   { matchId, label, url, referer?, userAgent?, sortOrder? }
 * DELETE ?id=
 */
export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });
    const matchId = req.nextUrl.searchParams.get("matchId");
    if (!matchId) return NextResponse.json({ error: "matchId required." }, { status: 400 });
    const { data, error } = await supabase
      .from("arena_live_match_qualities")
      .select("id, label, url, referer, user_agent, sort_order")
      .eq("match_id", matchId)
      .order("sort_order", { ascending: true });
    if (error) throw new Error("Lookup failed.");
    return NextResponse.json({ qualities: data ?? [] });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });
    const b = (await req.json().catch(() => null)) as {
      matchId?: string; label?: string; url?: string; referer?: string; userAgent?: string; sortOrder?: number;
    } | null;
    if (!b?.matchId || !b.label?.trim() || !b.url?.trim()) {
      return NextResponse.json({ error: "matchId, label and url are required." }, { status: 400 });
    }
    const { data, error } = await supabase
      .from("arena_live_match_qualities")
      .insert({
        match_id: b.matchId,
        label: b.label.trim(),
        url: b.url.trim(),
        referer: b.referer?.trim() || null,
        user_agent: b.userAgent?.trim() || null,
        sort_order: b.sortOrder ?? 0,
      } as never)
      .select()
      .single();
    if (error) throw new Error("Could not create quality entry.");
    return NextResponse.json({ quality: data });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id required." }, { status: 400 });
    const { error } = await supabase
      .from("arena_live_match_qualities")
      .delete()
      .eq("id", id);
    if (error) throw new Error("Could not delete quality entry.");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
