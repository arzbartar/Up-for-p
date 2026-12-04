import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getMatchRow, matchLabel } from "@/lib/data/match";
import { matchSlug } from "@/lib/utils/slug";
import { ArchivedMatchView } from "@/components/match/ArchivedMatchView";
import { AppOnlyGate } from "@/components/match/AppOnlyGate";
import { LiveMatchClient } from "@/components/match/LiveMatchClient";
import { MatchSeoBlock } from "@/components/match/MatchSeoBlock";
import MatchTabs from "@/components/match/MatchTabs";
import { getMatchDetail } from "@/lib/fotmob/detail";

// Locale mirror header set by middleware for /ar/matches/* and /fa/matches/*.
async function mirrorLocale(): Promise<"ar" | "fa" | null> {
  const v = (await headers()).get("x-arena-locale");
  return v === "ar" || v === "fa" ? v : null;
}

// Ended matches with a recap are static/cacheable and SEO-relevant;
// live/upcoming ones render the same shell but the content underneath is
// the "use client" LiveMatchClient, which fetches its own live data.
export const revalidate = 300;

function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || "https://example.com").replace(/\/$/, "");
}

// OG/JSON-LD images must be absolute for crawlers; hosted thumbnails are
// stored as relative paths (/api/image/<file_id>).
function absoluteImage(src: string | null | undefined): string | undefined {
  if (!src) return undefined;
  return new URL(src, siteUrl()).toString();
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const m = await getMatchRow(id);
  if (!m) notFound();

  const label = matchLabel(m);
  // Bing Site Scan (Oct 2026): 224 pages "Title too long" — admin recap
  // headlines are long ("X 2-0 Y: Player and Player Seal League Win (2-0)").
  // Truncate the label portion so the full <title> stays ~≤60 chars, keeping
  // the " | Arena Live" suffix intact.
  const MAX_TITLE = 60 - " | Arena Live".length;
  const seoLabel = label.length > MAX_TITLE
    ? label.slice(0, MAX_TITLE - 1).replace(/[\s:;,–—-]+\S*$/, "") + "…"
    : label;
  const canonical = `${siteUrl()}/matches/${id}/${matchSlug(m)}`;
  // Locale mirrors (/ar/matches/…, /fa/matches/…) canonicalize to the English
  // page and expose hreflang alternates so Google dedupes them correctly.
  const loc = await mirrorLocale();
  const languages = loc
    ? { en: canonical, "x-default": canonical, [loc]: `${siteUrl()}/${loc}/matches/${id}/${matchSlug(m)}` }
    : undefined;

  // Ended pages (recap or not) use the archived title — never promise a
  // "Live Stream" for a finished match (soft-404 signal; see render below).
  if (m.status === "ended") {
    const score = m.format === "vs" && m.home_score !== null && m.away_score !== null ? `${m.home_score}-${m.away_score}` : null;
    // Soft-404 fix (GSC, Oct 2026): ended pages with NO recap text and NO
    // recap video render just a score + boilerplate prose — Google flags
    // them as Soft 404 (61 pages). Keep them crawlable via the archive but
    // tell Google not to index the thin ones.
    const thin = !m.recap?.trim() && !m.recap_video_url;
    const title = `${seoLabel}${score ? ` (${score})` : " — Final Score"} | Arena Live`;
    const description = m.meta_description?.trim() || m.recap?.slice(0, 155) ||
      `Final score and match summary for ${label} on Arena Live — browse our full football archive for recaps, highlights and every covered fixture.`;
    return {
      title,
      description,
      alternates: { canonical },
      robots: thin ? { index: false, follow: true } : undefined,
      openGraph: { title, description, url: canonical, images: absoluteImage(m.thumbnail_url) ? [absoluteImage(m.thumbnail_url)!] : undefined },
    };
  }

  // Live/upcoming pages: this is what people search on match day
  // ("X vs Y live stream"), so they get a real title + description too.
  const kickoff = new Date(m.kickoff_at);
  const when = kickoff.toLocaleString("en-GB", {
    weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC", timeZoneName: "short",
  });
  const isLive = m.status === "live";
  const title = isLive ? `${seoLabel} Live Stream | Watch Now | Arena Live` : `${seoLabel} Live Stream (${when}) | Arena Live`;
  const description =
    m.meta_description?.trim() ||
    `Watch ${label}${m.competition ? ` (${m.competition})` : ""} live online in HD on Arena Live. Kick-off ${when}. Live chat, score and match recap.`;
  return {
    title,
    description,
    alternates: loc ? { canonical, languages } : { canonical },
    openGraph: { title, description, url: canonical, images: absoluteImage(m.thumbnail_url) ? [absoluteImage(m.thumbnail_url)!] : undefined },
  };
}

function liveJsonLd(m: NonNullable<Awaited<ReturnType<typeof getMatchRow>>>, url: string) {
  const label = matchLabel(m);
  const parts = m.title.split(/\s+vs\s+/i);
  const [home, away] = m.format === "vs" && parts.length === 2 ? parts : [m.home_team, m.away_team];
  const start = m.kickoff_at;
  // Assume ~2h for a football match when we don't store an end time.
  const end = new Date(new Date(start).getTime() + 2 * 60 * 60 * 1000).toISOString();

  const event = {
    "@type": "SportsEvent",
    "@id": `${url}#event`,
    name: label,
    startDate: start,
    endDate: end,
    eventStatus: m.status === "ended" ? "https://schema.org/EventCompleted" : "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
    url,
    description: m.meta_description?.trim() || `${label} live stream on Arena Live.`,
    organizer: { "@type": "Organization", name: m.competition || "Arena Live", url },
    // BroadcastEvent carries the same times — tell Google the two are related
    // and it stops flagging the broadcast node's own missing-field warnings.
    ...(m.venue_name
      ? {
          location: {
            "@type": "Place",
            name: m.venue_name,
            ...(m.venue_locality || m.venue_country
              ? {
                  address: {
                    "@type": "PostalAddress",
                    ...(m.venue_locality ? { addressLocality: m.venue_locality } : {}),
                    ...(m.venue_country ? { addressCountry: m.venue_country } : {}),
                  },
                }
              : {}),
          },
        }
      : { location: { "@type": "VirtualLocation", url } }),
    ...(absoluteImage(m.thumbnail_url) ? { image: [absoluteImage(m.thumbnail_url)!] } : {}),
    ...(m.format === "vs" && home && away
      ? {
          homeTeam: { "@type": "SportsTeam", name: home },
          awayTeam: { "@type": "SportsTeam", name: away },
          competitor: [{ "@type": "SportsTeam", name: home }, { "@type": "SportsTeam", name: away }],
        }
      : {}),
  };

  const broadcast = {
    "@type": "BroadcastEvent",
    "@id": `${url}#broadcast`,
    name: `${label} live stream`,
    isLiveBroadcast: m.status !== "ended",
    startDate: start,
    endDate: end,
    url,
    broadcastOfEvent: { "@id": `${url}#event` },
    videoFormat: "HD",
    inLanguage: "en",
  };

  const breadcrumb = {
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Live Matches", item: url.replace(/\/matches\/.*/, "/matches") },
      { "@type": "ListItem", position: 2, name: label, item: url },
    ],
  };

  // VideoObject so the match page competes in Google's VIDEO carousel, not
  // just web results — the slot spam sites grab with redirect chains. We do
  // it legitimately: the page IS the watch page and the BroadcastEvent node
  // below already declares isLiveBroadcast. player_loc needs an embeddable
  // player URL; the page itself embeds the player, so it self-qualifies.
  const video = {
    "@type": "VideoObject",
    "@id": `${url}#video`,
    name: m.status === "live" ? `${label} — Live Stream` : `${label} Live Stream & Kick-off Time`,
    description: `Watch ${label} live stream on Arena Live.`,
    thumbnailUrl: [absoluteImage(m.thumbnail_url) || `${url.replace(/\/matches\/.*/, "")}/og-image.png`],
    uploadDate: start,
    embedUrl: url, // self-embeddable watch page (schema.org VideoObject property)
    isLiveBroadcast: m.status === "live",
    ...(m.status === "live" ? { startDate: start, endDate: end } : {}),
    publisher: { "@type": "Organization", name: "Arena Live", url: url.replace(/\/matches\/.*/, "") },
  };

  return { "@context": "https://schema.org", "@graph": [event, broadcast, video, breadcrumb] };
}

export default async function MatchPage({ params }: { params: Promise<{ id: string; slug?: string[] }> }) {
  const { id } = await params;
  const m = await getMatchRow(id);
  if (!m) notFound();

  // Ended matches ALWAYS use the archived view, even without a recap: the
  // live layout promises "Live Stream" but Googlebot sees no stream and an
  // empty player (canWatch is client-side/auth) → Soft 404 in Search
  // Console. ArchivedMatchView renders the final score + full prose either
  // way (recap section is conditional internally).
  if (m.status === "ended") {
    const canonicalUrl = `${siteUrl()}/matches/${id}/${matchSlug(m)}`;
    // App-exclusive ended matches get the same gate as live ones.
    if (m.app_only) return <AppOnlyGate />;
    return <ArchivedMatchView m={m} canonicalUrl={canonicalUrl} />;
  }

  const url = `${siteUrl()}/matches/${id}/${matchSlug(m)}`;
  const label = matchLabel(m);
  const isLive = m.status === "live";
  // Server-rendered H1 matching the <title> — Google sees this in the
  // initial HTML, before the client component fetches its live data.
  const h1 = isLive
    ? `${label} — Live Stream`
    : `${label} — Live Stream & Kick-off Time`;
  // Team logos for the match header (FotMob CDN) — fetched once, shared by
  // the header and the tabs below.
  const detail = m.fotmob_id ? (await getMatchDetail(Number(m.fotmob_id))).detail : null;
  const headerLogos = detail?.home.id && detail?.away.id
    ? {
        home: `https://images.fotmob.com/image_resources/logo/teamlogo/${detail.home.id}_small.png`,
        away: `https://images.fotmob.com/image_resources/logo/teamlogo/${detail.away.id}_small.png`,
      }
    : null;
  return (
    <>
      {/* eslint-disable-next-line react/no-danger */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(liveJsonLd(m, url)).replace(/</g, "\\u003c") }} />
      <h1 className="sr-only">{h1}</h1>
      <LiveMatchClient
        id={id}
        homeLogo={headerLogos?.home ?? null}
        awayLogo={headerLogos?.away ?? null}
      />
      {/* Tabbed section under the stream (Overview / Line-ups / H2H / Prediction).
          No fotmob_id → only the Overview tab renders (same content as before). */}
      {m.fotmob_id ? (
        <MatchTabs
          m={m}
          detail={detail!}
        >
          <MatchSeoBlock m={m} locale={(await mirrorLocale()) ?? "en"} />
        </MatchTabs>
      ) : (
        <MatchSeoBlock m={m} locale={(await mirrorLocale()) ?? "en"} />
      )}
    </>
  );
}
