import type { Metadata } from "next";
import { headers } from "next/headers";
import { getDayMatches } from "@/lib/fotmob/client";
import ResultsClient, { type CompFeed } from "./ResultsClient";
import { ResultsSeoBlock } from "./ResultsSeoBlock";

// Server component: seeds the matches tab with real scores/fixtures in the
// initial HTML. The page was client-only before and Google flagged it as a
// Soft 404 (empty shell at crawl time).
//
// The seed DAY matters: the client groups matches by its LOCAL date while
// the server fetches by UTC date. Around midnight windows "today's" UTC feed
// can contain only matches the client files under yesterday → empty SSR →
// Soft 404 again. So we probe today first and fall back to ±1 day, passing
// the chosen day to the client as the initial tab.
export const metadata: Metadata = {
  title: "Football Results & Live Scores Today | Arena Live",
  description:
    "Live football scores, results and fixtures for today and this week — Premier League, La Liga, Champions League and more on Arena Live.",
  alternates: { canonical: "/results" },
};

// ISR: revalidate every 60s — live scores still update client-side; this gives
// Cloudflare/edge cacheable HTML and fixes volatile TTFB (was 0.8–7s per hit).
export const revalidate = 60;

function utcDay(offset: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

export default async function ResultsPage() {
  let bestComps: CompFeed[] = [];
  let bestDay = utcDay(0);
  let bestCount = -1;

  for (const offset of [0, -1, 1]) {
    try {
      const day = utcDay(offset);
      const { comps } = await getDayMatches(day);
      const count = (comps ?? []).reduce((n, c) => n + (c.matches?.length ?? 0), 0);
      if (count > bestCount) {
        bestCount = count;
        bestDay = day;
        bestComps = (comps ?? []) as unknown as CompFeed[];
      }
      if (bestCount > 0) break; // found content — don't over-fetch
    } catch {
      // try the next candidate day
    }
  }

  const h = await headers();
  const hv = h.get("x-arena-locale");
  const loc = hv === "ar" || hv === "fa" ? hv : "en";
  return (
    <>
      <ResultsClient initialComps={bestComps} seedDay={bestDay} />
      {/* Visible SEO prose (crawler-reliable text + internal competition
          links); localized for /ar/results and /fa/results mirrors. */}
      <ResultsSeoBlock
        comps={bestComps.map((c) => ({ name: c.name, count: c.matches?.length ?? 0 }))}
        locale={loc}
      />
    </>
  );
}
