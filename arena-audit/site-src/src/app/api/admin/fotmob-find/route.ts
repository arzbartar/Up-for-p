import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { findFotMobMatch } from "@/lib/fotmob/detail";
import { toSafeErrorResponse } from "@/lib/utils/errors";

// Admin helper: find the FotMob match id for a site match by date + team
// names (server-side call to the Arena Data Worker /find route). Returns up
// to 10 candidates, best name match first — the admin picks one and saves it
// on the match (fotmobId field), which enables the summary page + line-ups.
export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const date = req.nextUrl.searchParams.get("date") ?? "";
    const home = req.nextUrl.searchParams.get("home") ?? "";
    const away = req.nextUrl.searchParams.get("away") ?? "";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return NextResponse.json({ error: "date must be YYYY-MM-DD." }, { status: 400 });
    }
    const results = await findFotMobMatch(date, home, away);
    return NextResponse.json({ results });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
