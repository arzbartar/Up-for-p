import { NextRequest, NextResponse } from "next/server";
import { getLeagueStandings } from "@/lib/fotmob/client";
import { toSafeErrorResponse } from "@/lib/utils/errors";
import { withEdgeCache } from "@/lib/utils/edgeCache";

// GET /api/results/standings?compId=47
export async function GET(req: NextRequest) {
  try {
    const raw = req.nextUrl.searchParams.get("compId");
    if (!raw || !/^\d+$/.test(raw)) {
      return NextResponse.json({ error: "Missing or invalid compId." }, { status: 400 });
    }
    return await withEdgeCache(req, 600, async () => {
      const data = await getLeagueStandings(Number(raw));
      return NextResponse.json(data);
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
