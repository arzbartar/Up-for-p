import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";
import { buildMasterPlaylist } from "@/lib/utils/masterPlaylist";

/**
 * GET /api/master/<channelId>.m3u8 — dynamic HLS master playlist with the
 * channel's quality variants. Signed-in only (same gate as the channel API).
 * Every variant URL inside is a signed /api/stream proxy link — real
 * upstream URLs never appear, and signatures expire (6h).
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const channelId = id.replace(/\.m3u8$/i, "");
    const supabase = getSupabaseServerClient();
    if (!supabase) return new NextResponse("Not configured.", { status: 503 });

    // Same sign-in gate as /api/channels/[id]: membership unlocks playback.
    const session = await getSession(req);
    if (!session) return new NextResponse("Unauthorized.", { status: 401 });

    // Channel must exist and be active.
    const { data: ch } = await supabase
      .from("arena_live_channels")
      .select("id, is_active, category")
      .eq("id", channelId)
      .eq("is_active", true)
      .maybeSingle();
    if (!ch) return new NextResponse("Channel not found.", { status: 404 });

    const { playlist, error } = await buildMasterPlaylist(channelId, req.nextUrl.origin);
    if (error || !playlist) return new NextResponse(error ?? "No qualities.", { status: 404 });

    return new NextResponse(playlist, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.apple.mpegurl",
        "Cache-Control": "no-store", // signed links differ per request
      },
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
