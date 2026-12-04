"use client";

import { useEffect, useMemo, useState } from "react";
import { clsx } from "clsx";
import { Card, Badge, ErrorState, Skeleton, EmptyState } from "@/components/ui/Primitives";

// ---------- Types (FotMob feed shape, via /api/results/*) ----------

interface LiveMatch {
  id: number;
  utcTime: string;
  home: { id: number; name: string; shortName: string; score: number | null };
  away: { id: number; name: string; shortName: string; score: number | null };
  state: "pre" | "in" | "post";
  statusText: string;
}

export interface CompFeed {
  primaryId: number;
  leagueId: number;
  name: string;
  country: string;
  format: "league" | "groups+ko" | "knockout";
  matches: LiveMatch[];
}

interface Competition {
  id: number;
  name: string;
  country: string;
  format: string;
  logo: string;
}

interface TableRow {
  pos: number;
  team: { id: number; name: string; shortName: string; logo: string };
  played: number;
  wins: number;
  draws: number;
  losses: number;
  gd: string;
  pts: number;
  qualColor: string | null;
}

interface BracketPairing {
  home: { id: number; name: string; shortName: string; logo: string; score: number | null } | null;
  away: { id: number; name: string; shortName: string; logo: string; score: number | null } | null;
  matchId: number | null;
  utcTime: string | null;
  statusText: string;
}

interface BracketRound {
  stage: string;
  pairings: BracketPairing[];
}

interface StandingsData {
  compId: number;
  name: string;
  format: "league" | "groups+ko" | "knockout";
  legend: { title: string; color: string }[];
  groups: { groupName: string | null; rows: TableRow[] }[];
  playoff: BracketRound[];
}

type Tab = "matches" | "standings";

// ---------- Helpers ----------

// Local-timezone YYYY-MM-DD of an ISO timestamp (kickoff date as the user sees it).
function localDateKey(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function todayKey(): string {
  return localDateKey(new Date().toISOString());
}

function dayTabLabel(dateKey: string): string {
  const today = new Date();
  const d = new Date(dateKey + "T00:00:00");
  const diffDays = Math.round((d.getTime() - new Date(today.toDateString()).getTime()) / 86400000);
  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Tomorrow";
  if (diffDays === -1) return "Yesterday";
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

// Yesterday → +4 days (two more future days than before).
function dayWindow(): string[] {
  const days: string[] = [];
  for (let offset = -1; offset <= 4; offset++) {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    days.push(localDateKey(d.toISOString()));
  }
  return days;
}

// ---------- Small UI pieces ----------

function TeamCrest({ teamId, alt }: { teamId: number; alt: string }) {
  return (
    <img
      src={`https://images.fotmob.com/image_resources/logo/teamlogo/${teamId}.png`}
      alt={alt}
      className="h-5 w-5 shrink-0 object-contain"
      loading="lazy"
    />
  );
}

function MatchRow({ m }: { m: LiveMatch }) {
  const live = m.state === "in";
  const h = m.home.score;
  const a = m.away.score;
  const homeWin = h != null && a != null && h > a;
  const awayWin = h != null && a != null && a > h;
  const kickoff = new Date(m.utcTime);

  return (
    <Card className={clsx("flex items-center gap-3 py-3", live && "border-signal-green/30")}>
      <div className="flex w-14 shrink-0 flex-col items-start gap-1">
        <Badge tone={live ? "live" : m.state === "post" ? "default" : "preview"}>{m.statusText}</Badge>
        {m.state === "pre" && (
          <span className="text-[11px] text-mist-700">
            {kickoff.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center gap-2">
          <TeamCrest teamId={m.home.id} alt={m.home.shortName} />
          <span className={clsx("truncate text-sm", awayWin ? "text-mist-500" : "text-mist-100")}>
            {m.home.shortName}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <TeamCrest teamId={m.away.id} alt={m.away.shortName} />
          <span className={clsx("truncate text-sm", homeWin ? "text-mist-500" : "text-mist-100")}>
            {m.away.shortName}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 flex-col items-end text-sm font-semibold tabular-nums text-mist-100">
        <span className={awayWin ? "text-mist-400" : undefined}>{h ?? "–"}</span>
        <span className={homeWin ? "text-mist-400" : undefined}>{a ?? "–"}</span>
      </div>
    </Card>
  );
}

// Collapsible per-competition section (FotMob style): crest + name above its matches.
// NOTE: matches are ALWAYS rendered — collapsed state only hides them with
// the `hidden` class. Conditionally unmounting them left the SSR HTML with
// league headers but zero match rows, which Google classified as a Soft 404.
function LeagueSection({ comp, defaultOpen }: { comp: CompFeed; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  useEffect(() => {
    if (defaultOpen) setOpen(true);
  }, [defaultOpen]);

  return (
    <div className="space-y-2">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2 rounded-lg bg-void-800/70 px-3 py-2 text-left transition-colors hover:bg-void-800"
      >
        <span className={clsx("shrink-0 text-mist-700 transition-transform", open && "rotate-90")}>▸</span>
        <img
          src={`https://images.fotmob.com/image_resources/logo/leaguelogo/${comp.primaryId}.png`}
          alt={comp.name || "League logo"}
          className="h-5 w-5 object-contain"
          loading="lazy"
        />
        <h3 className="flex-1 truncate text-xs font-semibold uppercase tracking-wide text-mist-400">
          {comp.name}
        </h3>
        <span className="shrink-0 text-[11px] text-mist-700">{comp.matches.length}</span>
      </button>
      <div className={clsx("space-y-2", !open && "hidden")}>
        {comp.matches.map((m) => (
          <MatchRow key={m.id} m={m} />
        ))}
      </div>
    </div>
  );
}

// ---------- Tab: Matches ----------

function MatchesTab({ initialComps, seedDay }: { initialComps: CompFeed[]; seedDay?: string }) {
  // Seeded from the server render so crawlers see real match content; the
  // polling below keeps scores fresh after hydration. The server picks the
  // day with the most matches (seedDay) — today's UTC feed can be dominated
  // by late-evening games the client counts as "yesterday", which left the
  // SSR HTML empty (Soft 404).
  const [comps, setComps] = useState<CompFeed[] | null>(initialComps.length > 0 ? initialComps : null);
  const [error, setError] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState(seedDay && dayWindow().includes(seedDay) ? seedDay : todayKey());
  const [showLiveOnly, setShowLiveOnly] = useState(false);
  const days = dayWindow();

  // Past/today need fresh scores (2-min live cache); future days use the 24h
  // schedule cache — nothing can "change" in a match that hasn't started.
  const isPastOrToday = selectedDay <= todayKey();

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      fetch(`/api/results/fixtures?date=${selectedDay}${isPastOrToday ? "" : "&mode=schedule"}`)
        .then(async (r) => {
          const body = await r.json();
          if (!r.ok) throw new Error(body.error ?? "Could not load fixtures.");
          if (!cancelled) {
            setComps(body.comps ?? []);
            setError(null);
          }
        })
        .catch((err) => {
          if (!cancelled) setError(err instanceof Error ? err.message : "Could not load fixtures.");
        });
    load();
    const t = isPastOrToday ? setInterval(load, 60_000) : null;
    return () => {
      cancelled = true;
      if (t) clearInterval(t);
    };
  }, [selectedDay, isPastOrToday]);

  const sections = useMemo<CompFeed[]>(() => {
    let list = (comps ?? []).map((c) => ({
      ...c,
      // Keep only matches whose LOCAL kickoff date matches the selected tab.
      matches: c.matches.filter((m) => localDateKey(m.utcTime) === selectedDay),
    }));
    list = list.filter((c) => c.matches.length > 0);
    if (showLiveOnly) {
      list = list
        .map((c) => ({ ...c, matches: c.matches.filter((m) => m.state === "in") }))
        .filter((c) => c.matches.length > 0);
    }
    return [...list].sort((a, b) => {
      const aLive = a.matches.some((m) => m.state === "in") ? 0 : 1;
      const bLive = b.matches.some((m) => m.state === "in") ? 0 : 1;
      if (aLive !== bLive) return aLive - bLive;
      return 0; // server already sorted by popularity
    });
  }, [comps, selectedDay, showLiveOnly]);

  const liveCount = (comps ?? []).reduce(
    (n, c) => n + c.matches.filter((m) => m.state === "in").length,
    0
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {days.map((day) => (
            <button
              key={day}
              onClick={() => setSelectedDay(day)}
              className={clsx(
                "shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors",
                selectedDay === day ? "bg-ion-500 text-void-950" : "bg-void-800 text-mist-500 hover:text-mist-300"
              )}
            >
              {dayTabLabel(day)}
            </button>
          ))}
        </div>
        <button
          onClick={() => setShowLiveOnly((v) => !v)}
          className={clsx(
            "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
            showLiveOnly ? "bg-signal-green/20 text-signal-green" : "bg-void-800 text-mist-500 hover:text-mist-300"
          )}
        >
          <span
            className={clsx(
              "h-1.5 w-1.5 rounded-full",
              showLiveOnly && liveCount > 0 ? "animate-pulse bg-signal-green" : "bg-current opacity-40"
            )}
          />
          Live{liveCount > 0 ? ` (${liveCount})` : ""}
        </button>
      </div>

      {error && <ErrorState description={error} />}
      {!error && !comps && (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      )}
      {!error && comps && sections.length === 0 && (
        <EmptyState title={showLiveOnly ? "No live matches right now" : "No matches this day"} />
      )}

      {!error &&
        sections.map((c) => (
          <LeagueSection
            key={`${c.primaryId}-${c.leagueId}`}
            comp={c}
            defaultOpen={c.matches.some((m) => m.state === "in")}
          />
        ))}
    </div>
  );
}

// ---------- Tab: Standings ----------

function StandingsTable({ rows }: { rows: TableRow[] }) {
  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-void-700 text-left text-xs uppercase tracking-wide text-mist-700">
            <th className="px-3 py-2 font-medium">#</th>
            <th className="px-3 py-2 font-medium">Team</th>
            <th className="px-3 py-2 text-right font-medium">P</th>
            <th className="px-3 py-2 text-right font-medium">W</th>
            <th className="px-3 py-2 text-right font-medium">D</th>
            <th className="px-3 py-2 text-right font-medium">L</th>
            <th className="px-3 py-2 text-right font-medium">GD</th>
            <th className="px-3 py-2 text-right font-medium">Pts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.team.id} className="border-b border-void-700/60 last:border-0">
              <td className="px-3 py-2 tabular-nums text-mist-700">
                <span className="flex items-center gap-2">
                  <span
                    className="h-4 w-[3px] rounded-full"
                    style={{ backgroundColor: row.qualColor ?? "transparent" }}
                  />
                  {row.pos}
                </span>
              </td>
              <td className="px-3 py-2">
                <div className="flex items-center gap-2">
                  <TeamCrest teamId={row.team.id} alt={row.team.shortName} />
                  <span className="truncate text-mist-100">{row.team.shortName}</span>
                </div>
              </td>
              <td className="px-3 py-2 text-right tabular-nums text-mist-300">{row.played}</td>
              <td className="px-3 py-2 text-right tabular-nums text-mist-300">{row.wins}</td>
              <td className="px-3 py-2 text-right tabular-nums text-mist-300">{row.draws}</td>
              <td className="px-3 py-2 text-right tabular-nums text-mist-300">{row.losses}</td>
              <td className="px-3 py-2 text-right tabular-nums text-mist-300">{row.gd}</td>
              <td className="px-3 py-2 text-right tabular-nums font-medium text-mist-100">{row.pts}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function stageLabel(stage: string): string {
  const map: Record<string, string> = {
    "1/16": "Round of 32",
    "1/8": "Round of 16",
    "1/4": "Quarter-finals",
    "1/2": "Semi-finals",
    final: "Final",
  };
  return map[stage] ?? stage;
}

function BracketView({ rounds }: { rounds: BracketRound[] }) {
  return (
    <div className="space-y-4">
      {rounds.map((round) => (
        <div key={round.stage}>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-mist-400">
            {stageLabel(round.stage)}
          </h4>
          <div className="space-y-2">
            {round.pairings.map((p, i) => (
              <Card key={i} className="flex items-center gap-3 py-3">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex items-center gap-2">
                    {p.home ? (
                      <TeamCrest teamId={p.home.id} alt={p.home.shortName} />
                    ) : (
                      <span className="h-5 w-5 rounded-full bg-void-800" />
                    )}
                    <span className="truncate text-sm text-mist-100">{p.home?.shortName ?? "TBD"}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {p.away ? (
                      <TeamCrest teamId={p.away.id} alt={p.away.shortName} />
                    ) : (
                      <span className="h-5 w-5 rounded-full bg-void-800" />
                    )}
                    <span className="truncate text-sm text-mist-100">{p.away?.shortName ?? "TBD"}</span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end text-sm font-semibold tabular-nums text-mist-100">
                  <span>{p.home?.score ?? "–"}</span>
                  <span>{p.away?.score ?? "–"}</span>
                </div>
                <div className="w-12 shrink-0 text-right">
                  <Badge tone={p.statusText === "LIVE" ? "live" : p.statusText === "NS" ? "preview" : "default"}>
                    {p.statusText}
                  </Badge>
                </div>
              </Card>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function StandingsTab() {
  const [competitions, setCompetitions] = useState<Competition[] | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [data, setData] = useState<StandingsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Inside one competition: "Table", "Knockout" or both → sub-tab.
  const [view, setView] = useState<"table" | "ko">("table");

  useEffect(() => {
    fetch("/api/results/competitions?standings=1")
      .then((r) => r.json())
      .then((body) => {
        setCompetitions(body.competitions ?? []);
        if (body.competitions?.length) setSelected(body.competitions[0].id);
      });
  }, []);

  useEffect(() => {
    if (selected == null) return;
    setData(null);
    setError(null);
    setView("table");
    fetch(`/api/results/standings?compId=${selected}`)
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.error ?? "Could not load standings.");
        setData(body);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load standings."));
  }, [selected]);

  const hasTable = (data?.groups?.length ?? 0) > 0;
  const hasKo = (data?.playoff?.length ?? 0) > 0;

  if (!competitions) return <Skeleton className="h-64 w-full" />;

  return (
    <div className="space-y-4">
      {/* Compact dropdown picker instead of a wall of buttons (declutter). */}
      <select
        value={selected ?? ""}
        onChange={(e) => setSelected(Number(e.target.value))}
        className="w-full max-w-xs rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100"
        aria-label="Select competition standings"
      >
        {competitions.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>

      {error && <ErrorState description={error} />}
      {!error && !data && <Skeleton className="h-64 w-full" />}

      {!error && data && hasTable && hasKo && (
        <div className="flex gap-2 rounded-lg border border-void-700 bg-void-900 p-1 w-fit">
          {(["table", "ko"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={clsx(
                "rounded-md px-3 py-1 text-xs transition-colors",
                view === v ? "bg-ion-500 text-void-950" : "text-mist-500 hover:text-mist-300"
              )}
            >
              {v === "table" ? "Table" : "Knockout"}
            </button>
          ))}
        </div>
      )}

      {!error && data && view === "table" && data.legend.length > 0 && hasTable && (
        <div className="flex flex-wrap gap-3 text-[11px] text-mist-500">
          {data.legend.map((l) => (
            <span key={l.title} className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: l.color }} />
              {l.title}
            </span>
          ))}
        </div>
      )}

      {!error && data && (
        <>
          {/* Table view (single or grouped). Knockout-only comps fall through. */}
          {(view === "table" || !hasKo) &&
            (hasTable ? (
              <div className="space-y-4">
                {data.groups.map((g, gi) =>
                  g.rows.length === 0 ? null : (
                    <div key={gi}>
                      {g.groupName && (
                        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-mist-400">
                          {g.groupName}
                        </h4>
                      )}
                      <StandingsTable rows={g.rows} />
                    </div>
                  )
                )}
              </div>
            ) : hasKo ? (
              <BracketView rounds={data.playoff} />
            ) : (
              <EmptyState title="No standings available" />
            ))}

          {/* Knockout view — only when both exist (otherwise bracket already shown above). */}
          {view === "ko" && hasTable && hasKo && <BracketView rounds={data.playoff} />}
        </>
      )}
    </div>
  );
}

// ---------- Page ----------

export default function ResultsClient({
  initialComps,
  seedDay,
}: {
  initialComps: CompFeed[];
  seedDay?: string;
}) {
  const [tab, setTab] = useState<Tab>("matches");

  return (
    <div className="mx-auto max-w-3xl px-6 py-8 space-y-6">
      <h1 className="font-display text-2xl text-mist-100">Results</h1>

      <div className="flex gap-2 rounded-lg border border-void-700 bg-void-900 p-1 w-fit">
        {(["matches", "standings"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={clsx(
              "rounded-md px-4 py-1.5 text-sm transition-colors",
              tab === t ? "bg-ion-500 text-void-950" : "text-mist-500 hover:text-mist-300"
            )}
          >
            {t === "matches" ? "Matches" : "Standings"}
          </button>
        ))}
      </div>

      {tab === "matches" ? (
        <MatchesTab initialComps={initialComps} seedDay={seedDay} />
      ) : (
        <StandingsTab />
      )}
    </div>
  );
}
