import Link from "next/link";
import { renderSafeMarkdown } from "@/lib/utils/safeMarkdown";
import { Card, Badge } from "@/components/ui/Primitives";
import { GoogleSourcePromo } from "@/components/layout/GoogleSourcePromo";
import { parseVideoUrl } from "@/lib/utils/videoEmbed";
import { matchLabel, type MatchRow } from "@/lib/data/match";
import { competitionUrl, teamUrl } from "@/lib/utils/slug";

export function ArchivedMatchView({ m, canonicalUrl }: { m: MatchRow; canonicalUrl: string }) {
  const label = matchLabel(m);
  const score = m.format === "vs" && m.home_score !== null && m.away_score !== null ? `${m.home_score} – ${m.away_score}` : null;
  const video = m.recap_video_url ? parseVideoUrl(m.recap_video_url) : null;
  const recapHtml = m.recap ? renderSafeMarkdown(m.recap) : "";

  // Prefer the full official names in Title (e.g. "Atlético Madrid vs Real
  // Madrid") for the structured-data competitor entities — better entity
  // matching than the short home/away names used in compact UI. Falls back
  // to the short names if Title wasn't written in that exact "A vs B" form.
  const titleParts = m.title.split(/\s+vs\s+/i);
  const [fullHome, fullAway] =
    m.format === "vs" && titleParts.length === 2 ? titleParts : [m.home_team, m.away_team];

function absoluteImage(src: string | null | undefined): string | undefined {
  if (!src) return undefined;
  try {
    return new URL(src, "https://arenalive.ir").toString();
  } catch {
    return undefined;
  }
}

  // endDate: no stored end time → assume ~2h (same as liveJsonLd). Optional
  // but removes a warning. image: team/home thumbnail is a real page image.
  const endIso = new Date(new Date(m.kickoff_at).getTime() + 2 * 60 * 60 * 1000).toISOString();
  const eventJsonLd = {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: label,
    startDate: m.kickoff_at,
    endDate: endIso,
    eventStatus: "https://schema.org/EventCompleted",
    eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
    url: canonicalUrl,
    ...(absoluteImage(m.thumbnail_url) ? { image: [absoluteImage(m.thumbnail_url)!] } : {}),
    organizer: { "@type": "Organization", name: m.competition || "Arena Live", url: canonicalUrl },
    ...(m.format === "vs" && fullHome && fullAway
      ? { competitor: [{ "@type": "SportsTeam", name: fullHome }, { "@type": "SportsTeam", name: fullAway }] }
      : {}),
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
      : { location: { "@type": "VirtualLocation", url: canonicalUrl } }),
    description:
      m.meta_description?.trim() ||
      m.recap ||
      `Final score and match summary for ${label} on Arena Live — browse our full football archive for recaps, highlights and every covered fixture.`,
  };

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Match Archive", item: canonicalUrl.replace(/\/matches\/.*/, "/archive") },
      { "@type": "ListItem", position: 2, name: label, item: canonicalUrl },
    ],
  };

  // VideoObject for the recap link (YouTube / Vimeo / direct file) —
  // surfaces the page for video results. Only emitted when a recap video
  // actually exists; Clip startOffsets need timestamps we don't track, so
  // we omit hasPart rather than invent key moments.
  const videoJsonLd = video
    ? video.kind === "file" && /^\/api\/video\//.test(video.url)
      ? {
          // Only OUR OWN hosted clips get VideoObject — third-party .mp4s
          // (varzesh3 etc.) are not "the video of this page" and triggered
          // GSC "Video isn't on a watch page".
          "@context": "https://schema.org",
          "@type": "VideoObject",
          name: `${label} — Highlights${score ? ` (${score})` : ""}`,
          description: m.meta_description?.trim() || `Highlights of ${label}.`,
          ...(m.thumbnail_url ? { thumbnailUrl: [new URL(m.thumbnail_url, canonicalUrl).toString()] } : {}),
          uploadDate: m.kickoff_at,
          // .mp4-suffixed proxy URL (see /api/video/[id] route) — looks like a
          // media file to crawlers, satisfies the Content-Type expectation.
          contentUrl: new URL(`${video.url}/video.mp4`, canonicalUrl).toString(),
          // Dedicated watch page for this clip — tells Google the video has a
          // primary-content home, countering "supplementary content".
          embedUrl: new URL(video.url.replace(/^\/api\/video\//, "/video/"), canonicalUrl).toString(),
        }
      : null // YouTube/Vimeo/third-party: embed only, no VideoObject
    : null;

  return (
    <div className="mx-auto max-w-2xl px-6 py-8 space-y-5">
      {/* eslint-disable-next-line react/no-danger */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(eventJsonLd).replace(/</g, "\\u003c") }} />
      {/* eslint-disable-next-line react/no-danger */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd).replace(/</g, "\\u003c") }} />
      {videoJsonLd && (
        // eslint-disable-next-line react/no-danger
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(videoJsonLd).replace(/</g, "\\u003c") }} />
      )}

      <div>
        <Link href="/archive" className="text-xs text-mist-700 hover:text-mist-300">
          ← Match Archive
        </Link>
      </div>

      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl text-mist-100">{label}</h1>
          <p className="mt-1 text-sm text-mist-700">
            {m.competition ? (
              <>
                <Link href={competitionUrl(m.competition)} className="hover:text-mist-300 hover:underline">
                  {m.competition}
                </Link>
                {" · "}
              </>
            ) : null}
            {new Date(m.kickoff_at).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}
          </p>
        </div>
        <Badge tone="default">FULL-TIME</Badge>
      </div>

      {/* Preferred-source promo on archived (highlight/recap) pages too */}
      <div className="flex justify-center">
        <GoogleSourcePromo />
      </div>

      {m.format === "vs" && (m.home_team || m.away_team) && (
        <div className="flex flex-wrap gap-2">
          {[m.home_team, m.away_team].filter(Boolean).map((t) => (
            <Link
              key={t as string}
              href={teamUrl(t as string)}
              className="rounded-full border border-void-700 px-3 py-1 text-xs text-mist-300 hover:border-ion-500/40 hover:text-mist-100"
            >
              {t}
            </Link>
          ))}
        </div>
      )}

      {(m.thumbnail_url || score) && (
        <Card className="overflow-hidden p-0">
          {m.thumbnail_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={m.thumbnail_url} alt={`${label} match highlight poster`} className="aspect-video w-full object-cover" />
          )}
          {score && (
            <div className="p-5 text-center">
              <p className="text-3xl font-display text-mist-100">{score}</p>
            </div>
          )}
        </Card>
      )}

      {video && (
        <div className="aspect-video w-full overflow-hidden rounded-xl2 bg-void-900">
          {video.kind === "file" ? (
            // eslint-disable-next-line jsx-a11y/media-has-caption
            <video src={video.url} controls className="h-full w-full" />
          ) : (
            <iframe
              src={video.embedUrl}
              title={`${label} highlights`}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          )}
        </div>
      )}

      {m.recap && (
        <Card>
          {/* eslint-disable-next-line react/no-danger */}
          <div
            className="prose prose-invert prose-sm max-w-none leading-relaxed text-mist-300"
            dangerouslySetInnerHTML={{ __html: recapHtml }}
          />
        </Card>
      )}

      <Card className="text-center">
        <p className="text-sm text-mist-300">Catch the next match live, with chat.</p>
        <Link href="/signin" className="mt-2 inline-block text-sm font-medium text-ion-500 hover:underline">
          Sign up free with Google →
        </Link>
      </Card>
    </div>
  );
}
