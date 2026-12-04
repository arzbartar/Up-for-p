import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/utils/apiAuth";
import { verifySession } from "@/lib/utils/session";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";
import { buildMatchMasterPlaylist } from "@/lib/utils/matchMasterPlaylist";

/**
 * GET /api/master-match/<matchId>.m3u8 — dynamic HLS master playlist with the
 * match's quality variants (app only). Signed-in required (same gate as the
 * app match API). Variant URLs are signed — upstreams never leak.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const matchId = id.replace(/\.m3u8$/i, "");
    // Auth: cookie session (website) OR Bearer header OR ?t= query token.
    // The app player fetches the master directly (no headers), so the
    // short-lived session token rides in the query string.
    const authHeader = req.headers.get("authorization") || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    const qToken = req.nextUrl.searchParams.get("t") || "";
    const token = bearer || qToken;
    const session = token
      ? await verifySession(token).catch(() => null)
      : await getSession(req);
    if (!session || session.expiresAt < Date.now()) return new NextResponse("Unauthorized.", { status: 401 });

    const supabase = getSupabaseServerClient();
    if (!supabase) return new NextResponse("Not configured.", { status: 503 });
    const { data: m } = await supabase
      .from("arena_live_matches")
      .select("id")
      .eq("id", matchId)
      .maybeSingle();
    if (!m) return new NextResponse("Match not found.", { status: 404 });

    const { playlist, error } = await buildMatchMasterPlaylist(matchId, req.nextUrl.origin);
    if (error || !playlist) return new NextResponse(error ?? "No qualities.", { status: 404 });

    return new NextResponse(playlist, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.apple.mpegurl",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
