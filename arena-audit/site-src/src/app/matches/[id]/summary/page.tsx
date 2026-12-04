import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getMatchRow, matchLabel } from "@/lib/data/match";
import { matchSlug } from "@/lib/utils/slug";
import { SummaryBody } from "@/components/match/SummaryBody";

// Standalone match summary / stats page (Stage 3 SEO). Deliberately SEPARATE
// from the watch page — the watch page keeps the admin's embeds untouched;
// this page adds crawlable stats, timeline, line-ups and H2H from the Arena
// Data Worker. Pages without a fotmob_id 404 (no empty shells for Google).
//
// /fa/matches/<id>/summary and /ar/... are middleware rewrites of this route
// (x-arena-locale), exactly like the match page mirrors.

export const revalidate = 300; // ISR: worker cache does the real freshness

async function mirrorLocale(): Promise<"ar" | "fa" | null> {
  const v = (await headers()).get("x-arena-locale");
  return v === "ar" || v === "fa" ? v : null;
}

function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || "https://example.com").replace(/\/$/, "");
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const m = await getMatchRow(id);
  if (!m || !m.fotmob_id) notFound();

  const label = matchLabel(m);
  const loc = await mirrorLocale();
  const score =
    m.format === "vs" && m.home_score !== null && m.away_score !== null ? ` ${m.home_score}-${m.away_score}` : "";
  const title =
    loc === "fa"
      ? `${label}${score} — خلاصه و آمار بازی | Arena Live`
      : loc === "ar"
        ? `${label}${score} — ملخص وإحصائيات المباراة | Arena Live`
        : `${label}${score} — Match Summary & Stats | Arena Live`;
  const description =
    loc === "fa"
      ? `خلاصه، آمار کامل و ترکیب دو تیم در بازی ${label}${m.competition ? ` در ${m.competition}` : ""}. گل‌ها، آمار، تقابل دو تیم و صفحه‌ی پخش زنده در آرنا لایو.`
      : loc === "ar"
        ? `ملخص وإحصائيات وتشكيل مباراة ${label}${m.competition ? ` في ${m.competition}` : ""} مع الأهداف ومواجهات الفريقين وصفحة البث المباشر.`
        : `Full summary, stats and line-ups for ${label}${m.competition ? ` in ${m.competition}` : ""}: goals timeline, match stats, head-to-head and the live stream page.`;

  const canonical = `${siteUrl()}/matches/${id}/summary`;
  const languages: Record<string, string> = {
    en: canonical,
    "x-default": canonical,
    fa: `${siteUrl()}/fa/matches/${id}/summary`,
    ar: `${siteUrl()}/ar/matches/${id}/summary`,
  };
  return {
    title,
    description,
    alternates: { canonical, languages },
    openGraph: { title, description, url: canonical },
  };
}

export default async function MatchSummaryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await getMatchRow(id);
  // No fotmob_id → the page does not exist: never render an empty stats shell.
  if (!m || !m.fotmob_id) notFound();

  const loc = await mirrorLocale();
  const label = matchLabel(m);
  const site = siteUrl();

  // FAQPage JSON-LD — same honest-data policy as the rest of the site.
  const faq = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      {
        "@type": "Question",
        name: `What was the ${label} result?`,
        acceptedAnswer: {
          "@type": "Answer",
          text:
            m.home_score !== null && m.away_score !== null
              ? `${label} finished ${m.home_score}-${m.away_score}.`
              : `See the ${label} summary page for the latest score and stats.`,
        },
      },
      {
        "@type": "Question",
        name: `Where can I watch ${label} live?`,
        acceptedAnswer: {
          "@type": "Answer",
          text: `Arena Live streams ${label} — the live stream page is ${site}/matches/${m.id}/${matchSlug(m)}.`,
        },
      },
    ],
  };

  return (
    <>
      {/* eslint-disable-next-line react/no-danger */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faq).replace(/</g, "\\u003c") }} />
      <SummaryBody m={m} matchId={Number(m.fotmob_id)} locale={loc ?? "en"} />
    </>
  );
}
