import { NextRequest, NextResponse } from "next/server";
import { getDayMatches, getDayFixtures } from "@/lib/fotmob/client";
import { toSafeErrorResponse } from "@/lib/utils/errors";
import { withEdgeCache } from "@/lib/utils/edgeCache";

// GET /api/results/fixtures?date=YYYY-MM-DD&mode=schedule|live
// mode=schedule → 24h-cached fixture list (the schedule never changes)
// mode=live     → 2-minute cache with fresh scores/states (default)
// Both are additionally edge-cached (Cloudflare Cache API) so concurrent
// pollers never each re-parse the multi-MB FotMob feed (Error 1102 fix).
export async function GET(req: NextRequest) {
  try {
    const date = req.nextUrl.searchParams.get("date") ?? new Date().toISOString().slice(0, 10);
    const mode = req.nextUrl.searchParams.get("mode") === "schedule" ? "schedule" : "live";
    return await withEdgeCache(req, mode === "schedule" ? 3600 : 60, async () => {
      const data = mode === "schedule" ? await getDayFixtures(date) : await getDayMatches(date);
      return NextResponse.json(data);
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
