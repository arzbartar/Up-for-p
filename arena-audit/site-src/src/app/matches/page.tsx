import type { Metadata } from "next";
import { listMatchesForPage, type MatchRow } from "@/lib/data/matchList";
import { listHeroSlides } from "@/lib/data/slides";
import MatchesClient from "./MatchesClient";

// Server component: fetches the match list server-side so the initial HTML
// contains real match names/links. The page was previously client-only and
// Google classified it as a Soft 404 (empty shell at crawl time).
export const metadata: Metadata = {
  title: "Live Football Matches Today | Arena Live",
  description:
    "Watch live football matches streaming in HD. Upcoming fixtures with kick-off times, leagues and free live streams on Arena Live.",
  alternates: { canonical: "/matches" },
};

// ISR: revalidate every 60s — live scores still update client-side; this gives
// Cloudflare/edge cacheable HTML and fixes volatile TTFB (was 0.8–7s per hit).
export const revalidate = 60;

export default async function MatchesPage() {
  let initialMatches: MatchRow[] = [];
  let initialSlides: Awaited<ReturnType<typeof listHeroSlides>> = [];
  try {
    initialMatches = await listMatchesForPage();
  } catch {
    // fall back to the client fetch (empty initial list)
  }
  try {
    // Server-fetched so the hero image is discoverable in the initial HTML
    // (LCP) instead of appearing 1.5s+ late after a client-side fetch.
    initialSlides = await listHeroSlides("matches");
  } catch {
    // HeroSlider keeps its client-side fetch as fallback
  }
  return <MatchesClient initialMatches={initialMatches} initialSlides={initialSlides} />;
}
