import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTeamPage } from "@/lib/data/taxonomy";
import { TaxonomyView } from "@/components/taxonomy/TaxonomyView";
import { safeJsonLd } from "@/lib/utils/jsonLd";
import { matchUrl } from "@/lib/utils/slug";

export const revalidate = 300;

function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || "https://example.com").replace(/\/$/, "");
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const data = await getTeamPage(slug);
  if (!data) return { title: "Not found | Arena Live", robots: { index: false, follow: true } };

  const canonical = `/teams/${slug}`;
  const title = `${data.name} Fixtures, Live Matches & Results | Arena Live`;
  const next = data.upcoming[0];
  const description = next
    ? `Next up: ${next.title}. Upcoming ${data.name} fixtures with kickoff times, live match pages with chat, and recent results on Arena Live.`
    : `${data.name} results and match recaps, plus upcoming fixtures as soon as they're scheduled, on Arena Live.`;

  // A page with a single match is thin content: keep it crawlable but
  // out of the index until there's enough on it to be useful.
  const thin = data.upcoming.length + data.past.length < 2;

  return {
    title,
    description,
    alternates: { canonical },
    robots: thin ? { index: false, follow: true } : undefined,
    openGraph: { title, description, url: canonical },
  };
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const data = await getTeamPage(slug);
  if (!data) notFound();

  const base = siteUrl();
  const url = `${base}/teams/${slug}`;
  const items = [...data.upcoming, ...data.past].slice(0, 50);
  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": url,
        url,
        name: `${data.name} fixtures & results`,
        isPartOf: { "@id": `${base}/#website` },
        about: { "@type": "SportsTeam", name: data.name },
        mainEntity: {
          "@type": "ItemList",
          itemListElement: items.map((m, i) => ({
            "@type": "ListItem",
            position: i + 1,
            url: `${base}${matchUrl(m)}`,
            name: m.title,
          })),
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Teams", item: `${base}/teams` },
          { "@type": "ListItem", position: 2, name: data.name, item: url },
        ],
      },
    ],
  };

  return (
    <>
      {/* eslint-disable-next-line react/no-danger */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      <TaxonomyView
        kind="team"
        name={data.name}
        upcoming={data.upcoming}
        past={data.past}
        related={data.related}
        relatedHref={(s) => `/competitions/${s}`}
        relatedTitle="Competitions"
        backHref="/teams"
        backLabel="All teams"
      />
    </>
  );
}
