import Link from "next/link";
import { CheckCircle2, Radio, CalendarClock } from "lucide-react";
import { Card, Badge, EmptyState } from "@/components/ui/Primitives";
import { matchUrl } from "@/lib/utils/slug";
import type { TaxonomyEntry, TaxonomyMatch } from "@/lib/data/taxonomy";

function fmt(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  });
}

function MatchRowCard({ m }: { m: TaxonomyMatch }) {
  const score =
    m.status === "ended" && m.format === "vs" && m.home_score !== null && m.away_score !== null
      ? `${m.home_score}–${m.away_score}`
      : null;
  // Ended matches without a recap don't have an indexable page worth linking
  // to from here, but the match page still works, so link anyway.
  return (
    <Link href={matchUrl(m)}>
      <Card className="flex items-center justify-between gap-3 hover:border-ion-500/40 transition-colors">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-mist-100">{m.title}</p>
          <p className="mt-0.5 text-xs text-mist-700">
            {m.competition ? `${m.competition} · ` : ""}
            <time dateTime={m.kickoff_at}>{fmt(m.kickoff_at)}</time>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {score && <span className="text-sm font-semibold text-mist-100">{score}</span>}
          <Badge tone={m.status === "live" ? "live" : m.status === "upcoming" ? "preview" : "default"}>
            {m.status === "live" ? "LIVE" : m.status === "upcoming" ? "UPCOMING" : "FT"}
          </Badge>
        </div>
      </Card>
    </Link>
  );
}

export function TaxonomyView({
  kind,
  name,
  upcoming,
  past,
  related,
  relatedHref,
  relatedTitle,
  backHref,
  backLabel,
}: {
  kind: "competition" | "team";
  name: string;
  upcoming: TaxonomyMatch[];
  past: TaxonomyMatch[];
  related: TaxonomyEntry[];
  relatedHref: (slug: string) => string;
  relatedTitle: string;
  backHref: string;
  backLabel: string;
}) {
  return (
    <div className="mx-auto max-w-3xl px-6 py-8 space-y-6">
      <Link href={backHref} className="text-xs text-mist-700 hover:text-mist-300">
        ← {backLabel}
      </Link>

      <div>
        <h1 className="font-display text-2xl text-mist-100">
          {name} {kind === "competition" ? "fixtures, live matches & results" : "matches, fixtures & results"}
        </h1>
        <p className="mt-1 text-sm text-mist-700">
          {kind === "competition"
            ? `Upcoming ${name} fixtures with kickoff times, live match pages with chat, and full-time results with recaps.`
            : `Every ${name} match on Arena Live: upcoming fixtures, live match pages with chat, and past results with recaps.`}
        </p>
      </div>

      <section className="space-y-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-mist-300">
          <Radio size={14} /> Live &amp; upcoming
        </h2>
        {upcoming.length === 0 ? (
          <EmptyState title="No fixtures scheduled yet" description="New matches are added before each matchday." />
        ) : (
          <div className="space-y-2">
            {upcoming.map((m) => (
              <MatchRowCard key={m.id} m={m} />
            ))}
          </div>
        )}
      </section>

      {past.length > 0 && (
        <section className="space-y-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-mist-300">
            <CheckCircle2 size={14} /> Recent results
          </h2>
          <div className="space-y-2">
            {past.map((m) => (
              <MatchRowCard key={m.id} m={m} />
            ))}
          </div>
        </section>
      )}

      {related.length > 0 && (
        <section className="space-y-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-mist-300">
            <CalendarClock size={14} /> {relatedTitle}
          </h2>
          <div className="flex flex-wrap gap-2">
            {related.map((r) => (
              <Link
                key={r.slug}
                href={relatedHref(r.slug)}
                className="rounded-full border border-void-700 px-3 py-1 text-xs text-mist-300 hover:border-ion-500/40 hover:text-mist-100"
              >
                {r.name}
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export function TaxonomyIndex({
  title,
  intro,
  entries,
  href,
}: {
  title: string;
  intro: string;
  entries: TaxonomyEntry[];
  href: (slug: string) => string;
}) {
  return (
    <div className="mx-auto max-w-4xl px-6 py-8 space-y-6">
      <div>
        <h1 className="font-display text-2xl text-mist-100">{title}</h1>
        <p className="mt-1 text-sm text-mist-700">{intro}</p>
      </div>
      {entries.length === 0 ? (
        <EmptyState title="Nothing here yet" description="Check back once matches are scheduled." />
      ) : (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
          {entries.map((e) => (
            <Link key={e.slug} href={href(e.slug)}>
              <Card className="flex items-center justify-between hover:border-ion-500/40 transition-colors">
                <span className="truncate text-sm text-mist-100">{e.name}</span>
                <span className="text-xs text-mist-700">{e.matchCount}</span>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
