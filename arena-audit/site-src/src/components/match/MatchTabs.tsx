import Link from "next/link";
import { competitionUrl, teamUrl } from "@/lib/utils/slug";
import { LineupPitch } from "@/components/match/LineupPitch";
import { getLeagueStandings } from "@/lib/fotmob/client";
import type { MatchDetail } from "@/lib/fotmob/detail";
import type { MatchRow } from "@/lib/data/match";
import { PredictionClient } from "@/components/match/PredictionClient";

// CSS-only tabs under the live player (Stage 3): Overview / Line-ups /
// Head-to-head / Prediction. All four panels are server-rendered in the
// initial HTML (crawlable); switching is pure CSS radio buttons — zero JS,
// zero CPU. Only tabs with data render; no fotmob_id → panels 2/3/4 skip.

interface Props {
  m: MatchRow;
  detail: MatchDetail | null;
  children: React.ReactNode; // tab 1: the existing MatchSeoBlock
}

interface TeamPosition { pos: number; pts: number; played: number; wins: number; draws: number; losses: number; gd: string }

async function teamPositions(detail: MatchDetail, homeName: string, awayName: string): Promise<[TeamPosition | null, TeamPosition | null]> {
  const leagueId = detail.league?.id;
  if (!leagueId) return [null, null];
  try {
    const standings = await getLeagueStandings(leagueId);
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    const find = (name: string): TeamPosition | null => {
      for (const g of standings.groups) {
        for (const r of g.rows) {
          if (norm(r.team.name) === norm(name) || norm(r.team.shortName ?? "") === norm(name)) {
            return { pos: r.pos, pts: r.pts, played: r.played, wins: r.wins, draws: r.draws, losses: r.losses, gd: r.gd };
          }
        }
      }
      return null;
    };
    return [find(homeName), find(awayName)];
  } catch {
    return [null, null];
  }
}

function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function OverviewPanel({ m, detail, homePos, awayPos, children }: { m: MatchRow; detail: MatchDetail | null; homePos: TeamPosition | null; awayPos: TeamPosition | null; children: React.ReactNode }) {
  const label = m.title;
  const kickoff = new Date(m.kickoff_at);
  const when = kickoff.toLocaleString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
  const rankLine =
    homePos && awayPos
      ? `${m.home_team ?? detail?.home.name} sit ${ordinal(homePos.pos)} on ${homePos.pts} points (${homePos.wins}W ${homePos.draws}D ${homePos.losses}L in ${homePos.played}), while ${m.away_team ?? detail?.away.name} are ${ordinal(awayPos.pos)} with ${awayPos.pts} points (${awayPos.wins}W ${awayPos.draws}D ${awayPos.losses}L in ${awayPos.played}).`
      : null;
  return (
    <div className="mx-auto max-w-3xl space-y-3 text-sm leading-6 text-mist-300">
      <p>
        <strong className="text-mist-100">{label}</strong> {m.status === "live" ? "is streaming live right now" : m.status === "upcoming" ? `kicks off on ${when} (UTC)` : "has finished"}{m.competition ? ` in the ${m.competition}` : ""}.
      </p>
      {rankLine ? <p>{rankLine}</p> : null}
      {children}
    </div>
  );
}

function LineupsPanel({ detail }: { detail: MatchDetail }) {
  return (
    <LineupPitch
      home={{ name: detail.home.name, lineup: detail.lineup.home }}
      away={{ name: detail.away.name, lineup: detail.lineup.away }}
      locale="en"
    />
  );
}

function H2HPanel({ detail }: { detail: MatchDetail }) {
  // FotMob-style: team names + capsules (Won / Drawn / Won) between them,
  // then the past meetings with the score centered. Team logos come later
  // (FotMob team ids are available if we add logos to the worker trim).
  const [w, d, l] = detail.h2h.summary ?? [0, 0, 0];
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-xl border border-void-700 bg-void-900 px-4 py-4">
        <span className="flex items-center gap-2 text-sm font-semibold text-mist-100">
          {teamLogo(detail.home.id) && <img src={teamLogo(detail.home.id)!} alt="" width={22} height={22} className="h-[22px] w-[22px] object-contain" loading="lazy" />}
          {detail.home.name}
        </span>
        <span className="flex items-center gap-2">
          <span className="rounded-full px-3 py-1 text-xs font-bold text-white" style={{ background: "#d81f26" }}>
            {w} Won
          </span>
          <span className="rounded-full border border-void-700 bg-void-800 px-3 py-1 text-xs font-bold text-mist-300">
            {d} Drawn
          </span>
          <span className="rounded-full px-3 py-1 text-xs font-bold text-white" style={{ background: "#1d4ed8" }}>
            {l} Won
          </span>
        </span>
        <span className="flex items-center gap-2 text-sm font-semibold text-mist-100">
          {detail.away.name}
          {teamLogo(detail.away.id) && <img src={teamLogo(detail.away.id)!} alt="" width={22} height={22} className="h-[22px] w-[22px] object-contain" loading="lazy" />}
        </span>
      </div>
      <ul className="max-w-2xl space-y-2">
        {detail.h2h.matches.slice(0, 12).map((mt, i) => (
          <li key={i} className="flex items-center gap-x-3 rounded-lg border border-void-800 bg-void-900/60 px-3 py-2 text-sm">
            <span className="w-24 shrink-0 font-mono text-xs text-mist-700">{mt.utcTime?.slice(0, 10)}</span>
            <span className="flex flex-1 items-center justify-end gap-2 truncate text-right text-mist-300">
              <span className="truncate">{mt.home}</span>
              {teamLogo(mt.homeId) && <img src={teamLogo(mt.homeId)!} alt="" width={18} height={18} className="h-[18px] w-[18px] shrink-0 object-contain" loading="lazy" />}
            </span>
            <span className="shrink-0 rounded-md bg-void-800 px-2.5 py-0.5 font-mono text-xs font-bold text-mist-100">{mt.score}</span>
            <span className="flex flex-1 items-center gap-2 truncate text-mist-300">
              {teamLogo(mt.awayId) && <img src={teamLogo(mt.awayId)!} alt="" width={18} height={18} className="h-[18px] w-[18px] shrink-0 object-contain" loading="lazy" />}
              <span className="truncate">{mt.away}</span>
            </span>
            <span className="hidden shrink-0 text-xs text-mist-700 sm:block">{mt.league}</span>
          </li>
        ))}
        {detail.h2h.matches.length === 0 && <li className="text-mist-700">No previous meetings on record.</li>}
      </ul>
    </div>
  );
}

// Prediction tab: the interactive voting form is a small client island;
// the reward banner + leaderboard link stay server-rendered/crawlable.
function PredictionPanel({ fotmobId, kickoff, homeName, awayName, homeLogo, awayLogo }: { fotmobId: number; kickoff: string | null; homeName: string; awayName: string; homeLogo: string | null; awayLogo: string | null }) {
  return (
    <div className="space-y-3">
      <PredictionClient fotmobId={fotmobId} kickoff={kickoff} homeName={homeName} awayName={awayName} homeLogo={homeLogo} awayLogo={awayLogo} />
      <p className="text-center text-xs text-mist-700">
        <Link href="/predictions" className="text-ion-500 hover:underline">Monthly leaderboard →</Link>
      </p>
    </div>
  );
}

const teamLogo = (id: number | null | undefined) =>
  id ? `https://images.fotmob.com/image_resources/logo/teamlogo/${id}_small.png` : null;

const TABS: { id: string; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "lineups", label: "Line-ups" },
  { id: "h2h", label: "Head to Head" },
  { id: "prediction", label: "Prediction" },
];

export default async function MatchTabs({ m, detail, children }: Props) {
  const hasDetail = Boolean(detail);
  // team positions from league standings (best-effort)
  let homePos: TeamPosition | null = null;
  let awayPos: TeamPosition | null = null;
  if (detail) {
    const [hp, ap] = await teamPositions(detail, m.home_team ?? detail.home.name, m.away_team ?? detail.away.name);
    homePos = hp;
    awayPos = ap;
  }
  const visible = [
    { id: "overview", label: "Overview", node: <OverviewPanel m={m} detail={detail} homePos={homePos} awayPos={awayPos}>{children}</OverviewPanel> },
    hasDetail && (detail!.lineup.home?.players.length || detail!.lineup.away?.players.length)
      ? { id: "lineups", label: "Line-ups", node: <LineupsPanel detail={detail!} /> }
      : null,
    hasDetail && (detail!.h2h.matches.length > 0 || detail!.h2h.summary)
      ? { id: "h2h", label: "Head to Head", node: <H2HPanel detail={detail!} /> }
      : null,
    hasDetail ? { id: "prediction", label: "Prediction", node: <PredictionPanel
            fotmobId={detail!.matchId}
            kickoff={detail!.utcTime}
            homeName={detail!.home.name}
            awayName={detail!.away.name}
            homeLogo={teamLogo(detail!.home.id)}
            awayLogo={teamLogo(detail!.away.id)}
          /> } : null,
  ].filter(Boolean) as { id: string; label: string; node: React.ReactNode }[];

  return (
    <section className="mx-auto max-w-7xl px-6 pb-10">
      {/* CSS-only tabs: radio inputs before the panels, labels as tab buttons.
          No JS, panels stay in the crawled HTML. */}
      <style>{`
        .mtabs input { display: none; }
        .mtabs .mpanel { display: none; }
        ${visible.map((t, i) => `#mtab-${t.id}:checked ~ .mpanels #mpanel-${t.id} { display: block; }`).join("\n        ")}
        ${visible.map((t) => `#mtab-${t.id}:checked ~ .mtabbar label[for="mtab-${t.id}"] { color: #e5e7eb; border-color: #7c3aed; }`).join("\n        ")}
        #mtab-overview:checked ~ .mtabbar label[for="mtab-overview"], .mtabbar label { color: #6b7280; }
      `}</style>
      <div className="mtabs">
        {visible.map((t, i) => (
          <input key={t.id} type="radio" name="matchtab" id={`mtab-${t.id}`} defaultChecked={i === 0} />
        ))}
        <div className="mtabbar flex gap-1 overflow-x-auto border-b border-void-700">
          {visible.map((t) => (
            <label
              key={t.id}
              htmlFor={`mtab-${t.id}`}
              className="cursor-pointer whitespace-nowrap border-b-2 border-transparent px-4 py-2 text-sm font-medium hover:text-mist-300"
            >
              {t.label}
            </label>
          ))}
        </div>
        <div className="mpanels mt-5">
          {visible.map((t) => (
            <div key={t.id} id={`mpanel-${t.id}`} className="mpanel">
              {t.node}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
