"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Radio, Clock, CheckCircle2, Search, BellRing } from "lucide-react";
import { TeamBadge } from "@/components/ui/TeamBadge";
import { KickoffCountdown } from "@/components/ui/KickoffCountdown";
import { GoogleSourcePromo } from "@/components/layout/GoogleSourcePromo";
import { NativeBanner } from "@/components/layout/AdSlots";
import { Card, Badge, EmptyState, ErrorState, Skeleton, Button } from "@/components/ui/Primitives";
import { HeroSlider } from "@/components/home/HeroSlider";
import type { HeroSlide } from "@/lib/data/slides";
import { useAuth } from "@/lib/auth/AuthContext";
import { matchUrl } from "@/lib/utils/slug";
import type { MatchRow } from "@/lib/data/matchList";

interface Match extends MatchRow {}

const STATUS_BADGE = {
  live: { tone: "live" as const, icon: Radio, label: "LIVE" },
  upcoming: { tone: "preview" as const, icon: Clock, label: "Upcoming" },
  ended: { tone: "default" as const, icon: CheckCircle2, label: "Ended" },
};

const STATUS_FILTERS = ["all", "live", "upcoming"] as const;
type StatusFilter = (typeof STATUS_FILTERS)[number];

export default function MatchesClient({ initialMatches, initialSlides }: { initialMatches: MatchRow[]; initialSlides: HeroSlide[] }) {
  const { user, loading } = useAuth();
  // Seeded from the server render so crawlers see real match content;
  // refreshed client-side to stay live.
  const [matches, setMatches] = useState<Match[] | null>(
    initialMatches.length > 0 ? initialMatches : null
  );
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [followedIds, setFollowedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    let alive = true;
    fetch("/api/matches")
      .then((res) => res.json())
      .then((data) => {
        if (alive) setMatches(data.matches ?? []);
      })
      .catch(() => {
        // keep the SSR list on network failure — don't blank the page
        if (alive && !initialMatches.length) setError("Could not load matches.");
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!user) {
      setFollowedIds(new Set());
      return;
    }
    fetch("/api/follows")
      .then((res) => res.json())
      .then((data) => setFollowedIds(new Set<string>(data.matchIds ?? [])))
      .catch(() => {});
  }, [user]);

  const competitions = useMemo(
    () => Array.from(new Set((matches ?? []).map((m) => m.competition).filter(Boolean))) as string[],
    [matches]
  );
  const [competitionFilter, setCompetitionFilter] = useState<string>("all");

  const filtered = useMemo(() => {
    if (!matches) return null;
    const q = query.trim().toLowerCase();
    return matches.filter((m) => {
      if (statusFilter !== "all" && m.status !== statusFilter) return false;
      if (competitionFilter !== "all" && m.competition !== competitionFilter) return false;
      if (!q) return true;
      const label = m.format === "event" ? m.title : `${m.home_team ?? ""} ${m.away_team ?? ""}`;
      return `${label} ${m.title} ${m.competition ?? ""}`.toLowerCase().includes(q);
    });
  }, [matches, query, statusFilter, competitionFilter]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 md:px-6 md:py-8 space-y-6">
      <header className="flex items-center justify-between">
        <Link href="/matches" className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-ion-500 shadow-glow" />
          <span className="font-display text-lg text-mist-100">Arena Live</span>
        </Link>
        {!loading &&
          (user ? (
            <Link href="/profile" className="text-sm text-mist-300 hover:text-mist-100">
              {user.displayName || user.username}
            </Link>
          ) : (
            <Link href="/signin">
              <Button>Sign in</Button>
            </Link>
          ))}
      </header>

      <HeroSlider initialSlides={initialSlides} />

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="font-display text-2xl text-mist-100">Matches</h1>
        <div className="flex gap-3 text-xs">
          <Link href="/competitions" className="text-mist-700 hover:text-mist-300 hover:underline">
            Browse by league →
          </Link>
          <Link href="/teams" className="text-mist-700 hover:text-mist-300 hover:underline">
            Browse by team →
          </Link>
        </div>
      </div>

      {matches && matches.length > 0 && (
        <div className="space-y-2">
          {/* Preferred-source promo (same as the landing pages) */}
          <div className="flex justify-center pb-1">
            <GoogleSourcePromo />
          </div>
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist-700" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search team, event or league…"
              className="w-full rounded-lg border border-void-700 bg-void-900 py-2 pl-9 pr-3 text-sm text-mist-100 placeholder:text-mist-700"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f}
                onClick={() => setStatusFilter(f)}
                className={`rounded-full border px-3 py-1 text-xs capitalize ${
                  statusFilter === f
                    ? "border-ion-500/50 bg-ion-500/10 text-ion-500"
                    : "border-void-700 text-mist-700"
                }`}
              >
                {f}
              </button>
            ))}
            {competitions.length > 0 && (
              <select
                value={competitionFilter}
                onChange={(e) => setCompetitionFilter(e.target.value)}
                className="rounded-full border border-void-700 bg-void-900 px-3 py-1 text-xs text-mist-300"
              >
                <option value="all">All leagues</option>
                {competitions.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      )}

      {!matches && !error && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      )}

      {error && <ErrorState description={error} />}

      {matches && matches.length === 0 && (
        <EmptyState title="No matches yet" description="Check back once the admin schedules the next match." />
      )}

      {filtered && filtered.length === 0 && matches && matches.length > 0 && (
        <EmptyState title="No matches match your filters" description="Try a different search or filter." />
      )}

      {filtered && filtered.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <NativeBanner className="sm:col-span-2" />
          {filtered.map((m) => {
            const s = STATUS_BADGE[m.status];
            const Icon = s.icon;
            return (
              <Link key={m.id} href={matchUrl(m)}>
                {/* p-0 removes Card's own padding so the thumbnail sits flush
                    against the card edges with no frame around it — the box
                    is exactly the image. Text padding is applied separately
                    below. All thumbnails are 16:9, so aspect-video +
                    object-cover renders them at their true proportions
                    without cropping, and keeps every card the same height. */}
                <Card className="h-full overflow-hidden p-0 hover:border-ion-500/40 transition-colors">
                  {m.thumbnail_url && (
                  // No thumbnail → no empty 16:9 box: the card starts at the
                  // badge scoreboard directly (status badge moves with it).
                  <div className="relative aspect-video w-full overflow-hidden bg-void-800">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={m.thumbnail_url} alt={`${m.home_team} vs ${m.away_team} match poster`} className="h-full w-full object-cover" loading="lazy" width={640} height={360} />
                    <div className="absolute left-2 top-2 flex items-center gap-1.5">
                      <Badge tone={s.tone}>
                        <Icon size={11} className="mr-1 inline" />
                        {s.label}
                      </Badge>
                      {followedIds.has(m.id) && (
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-void-950/70 text-ion-500">
                          <BellRing size={11} />
                        </span>
                      )}
                    </div>
                  </div>
                  )}

                  <div className="space-y-2 p-4">
                    {m.format === "event" ? (
                      <p className="text-sm font-medium text-mist-100">{m.title}</p>
                    ) : m.thumbnail_url ? (
                      // Thumbnail already carries the visual identity (banner
                      // artwork usually has flags/crests) — plain names only.
                      <p className="text-sm font-medium text-mist-100">
                        {m.home_team} <span className="text-mist-700">vs</span> {m.away_team}
                      </p>
                    ) : (
                      // No thumbnail: status badge + mini scoreboard.
                      <div>
                        <div className="mb-2 flex items-center gap-1.5">
                          <Badge tone={s.tone}>
                            <Icon size={11} className="mr-1 inline" />
                            {s.label}
                          </Badge>
                          {followedIds.has(m.id) && (
                            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-void-950/70 text-ion-500">
                              <BellRing size={11} />
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <TeamBadge name={m.home_team} />
                          <span className="truncate text-sm font-medium text-mist-100">{m.home_team}</span>
                        </div>
                        <span className="shrink-0 text-xs text-mist-700">vs</span>
                        <div className="flex min-w-0 flex-1 items-center justify-end gap-2 text-right">
                          <span className="truncate text-sm font-medium text-mist-100">{m.away_team}</span>
                          <TeamBadge name={m.away_team} />
                        </div>
                        </div>
                      </div>
                    )}
                    <p className="text-xs text-mist-700">
                      {m.competition ? `${m.competition} · ` : ""}
                      <KickoffCountdown iso={m.kickoff_at} status={m.status} />
                    </p>
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
