import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { getViewerCount } from "@/lib/utils/viewerCount";

export const dynamic = "force-dynamic";

/**
 * Read-only viewer count for the match page header. The old presence ping
 * endpoint was disabled (bot abuse) — this one only READS the presence table
 * server-side (no writes, nothing for bots to flood), so the "N watching"
 * badge is back above the player.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = getSupabaseServerClient();
  if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });
  try {
    const count = await getViewerCount(supabase, id);
    return NextResponse.json({ count });
  } catch {
    return NextResponse.json({ count: 0 });
  }
}
