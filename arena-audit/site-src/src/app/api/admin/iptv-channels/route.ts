import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { toSafeErrorResponse } from "@/lib/utils/errors";
import { listPlaylistChannels } from "@/lib/utils/iptvPlaylist";

// GET /api/admin/iptv-channels?playlist=<url>&q=<query>
//
// Admin helper: fetch an IPTV master playlist and return matching channel
// names (max 50) so the admin can pick one instead of typing it. The full
// playlist is never returned to the client.
export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const playlist = req.nextUrl.searchParams.get("playlist")?.trim() ?? "";
    const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
    if (!/^https?:\/\//i.test(playlist)) {
      return NextResponse.json({ error: "Enter a valid playlist URL." }, { status: 400 });
    }

    const { channels, error } = await listPlaylistChannels(playlist, q, 50);
    if (error) return NextResponse.json({ error }, { status: 502 });
    return NextResponse.json({ channels });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
