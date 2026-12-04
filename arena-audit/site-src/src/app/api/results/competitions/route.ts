import { NextResponse } from "next/server";
import { compsForStandings, trackedCompetitions, leagueLogoUrl } from "@/lib/fotmob/client";

// GET /api/results/competitions?standings=1 → comps relevant for the standings tab
export async function GET(req: Request) {
  const url = new URL(req.url);
  const forStandings = url.searchParams.get("standings") === "1";
  const comps = forStandings ? compsForStandings() : trackedCompetitions();
  return NextResponse.json({
    competitions: comps.map((c) => ({
      id: c.id,
      // Tier label in the picker so "UEFA Nations League" A/B/C/D are distinct.
      name: c.tier ? `${c.name} ${c.tier}` : c.name,
      country: c.country,
      format: c.format,
      logo: leagueLogoUrl(c.id),
    })),
  });
}
