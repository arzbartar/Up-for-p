import Link from "next/link";
import { competitionUrl } from "@/lib/utils/slug";
import { getMatchDetail, type MatchDetail } from "@/lib/fotmob/detail";
import { LineupPitch } from "@/components/match/LineupPitch";
import { matchLabel } from "@/lib/data/match";
import type { MatchRow } from "@/lib/data/match";

// The whole summary content, server-rendered. Shared by the English page and
// the /fa, /ar middleware mirrors (locale switches prose + direction).

type SeoLocale = "en" | "fa" | "ar";

const STRINGS = {
  en: {
    title: (l: string, s: string) => `${l} — Match Summary`,
    stats: "Match stats", events: "Timeline", h2h: "Head to head", info: "Match info",
    referee: "Referee", venue: "Venue", comp: "Competition", round: "Round",
    watch: "Watch this match live", summaryCta: "Full live stream page →",
    xg: "Expected goals (xG)", noSummary: "Stats and line-ups for this match will appear here once data is available.",
    lineups: "Line-ups", poss: "Possession", shots: "Shots", summary: "Summary",
    played: "Final score", live: "Live now",
  },
  fa: {
    title: (l: string, s: string) => `${l} — خلاصه و آمار بازی`,
    stats: "آمار بازی", events: "رویدادها", h2h: "تقابل دو تیم", info: "اطلاعات بازی",
    referee: "داور", venue: "ورزشگاه", comp: "مسابقات", round: "هفته",
    watch: "تماشای پخش زنده این بازی", summaryCta: "صفحه‌ی کامل پخش زنده ←",
    xg: "گل مورد انتظار (xG)", noSummary: "آمار و ترکیب این بازی به‌محض موجود شدن اینجا نمایش داده می‌شود.",
    lineups: "ترکیب دو تیم", poss: "مالکیت", shots: "شوت‌ها", summary: "خلاصه‌ی بازی",
    played: "نتیجه‌ی نهایی", live: "در جریان",
  },
  ar: {
    title: (l: string, s: string) => `${l} — ملخص المباراة`,
    stats: "إحصائيات المباراة", events: "الأحداث", h2h: "المواجهات المباشرة", info: "معلومات المباراة",
    referee: "الحكم", venue: "الملعب", comp: "المسابقة", round: "الجولة",
    watch: "شاهد المباراة بث مباشر", summaryCta: "صفحة البث المباشر الكاملة ←",
    xg: "الأهداف المتوقعة (xG)", noSummary: "ستظهر الإحصائيات والتشكيل هنا فور توفرها.",
    lineups: "تشكيل الفريقين", poss: "الاستحواذ", shots: "التسديدات", summary: "الملخص",
    played: "النتيجة النهائية", live: "مباشر الآن",
  },
} as const;

function statLabel(name: string): string {
  // FotMob stat names are lowercase english keys like "Big chances created".
  return name;
}

function Timeline({ d, locale }: { d: MatchDetail; locale: SeoLocale }) {
  if (!d.events.length) return null;
  return (
    <section>
      <h2 className="mb-3 font-display text-lg text-mist-100">{STRINGS[locale].events}</h2>
      <ul className="space-y-1.5 text-sm">
        {d.events.map((e, i) => (
          <li key={i} className="flex items-center gap-3 text-mist-300">
            <span className="w-12 shrink-0 font-mono text-xs text-mist-700">{e.timeStr}&apos;</span>
            <span className="flex-1">
              {e.type === "goal" || e.type === "penalty" ? "⚽ " : e.type === "own-goal" ? "🥅 " : e.type === "yellow-card" ? "🟨 " : e.type === "red-card" ? "🟥 " : e.type === "substitution" ? "🔁 " : ""}
              {e.playerName}
            </span>
            <span className="shrink-0 font-mono text-xs">
              {e.home ? `${e.homeScore}` : `${e.awayScore}`}–{e.home ? `${e.awayScore}` : `${e.homeScore}`}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function StatsTable({ d, locale }: { d: MatchDetail; locale: SeoLocale }) {
  if (!d.stats.rows.length) return null;
  const s = STRINGS[locale];
  return (
    <section>
      <h2 className="mb-3 font-display text-lg text-mist-100">{s.stats}</h2>
      {d.stats.xg && (
        <p className="mb-3 text-sm text-mist-300">
          {s.xg}: <strong className="text-mist-100">{d.stats.xg.home}</strong> – <strong className="text-mist-100">{d.stats.xg.away}</strong>
        </p>
      )}
      <table className="w-full max-w-xl text-sm">
        <tbody>
          {d.stats.rows.map((r, i) => (
            <tr key={i} className="border-b border-void-800">
              <td className="py-1.5 pr-3 text-right font-medium text-mist-100">{String(r.home)}</td>
              <td className="py-1.5 text-center text-xs text-mist-700">{statLabel(r.name)}</td>
              <td className="py-1.5 pl-3 font-medium text-mist-100">{String(r.away)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function H2H({ d, locale }: { d: MatchDetail; locale: SeoLocale }) {
  if (!d.h2h.matches.length) return null;
  const s = STRINGS[locale];
  return (
    <section>
      <h2 className="mb-3 font-display text-lg text-mist-100">{s.h2h}</h2>
      {d.h2h.summary && (
        <p className="mb-2 text-sm text-mist-300">
          {d.h2h.summary[0]} – {d.h2h.summary[1]} – {d.h2h.summary[2]}
        </p>
      )}
      <ul className="max-w-xl space-y-1 text-sm text-mist-300">
        {d.h2h.matches.slice(0, 8).map((m, i) => (
          <li key={i} className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-mono text-xs text-mist-700">{m.utcTime?.slice(0, 10)}</span>
            <span>{m.home} {m.score} {m.away}</span>
            <span className="text-xs text-mist-700">({m.league})</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Info({ d, m, locale }: { d: MatchDetail; m: MatchRow; locale: SeoLocale }) {
  const s = STRINGS[locale];
  const rows: [string, string | null][] = [
    [s.comp, d.league?.name ?? m.competition],
    [s.round, d.league?.round ?? null],
    [s.venue, d.venue ?? m.venue_name],
    [s.referee, d.referee],
  ];
  return (
    <section>
      <h2 className="mb-3 font-display text-lg text-mist-100">{s.info}</h2>
      <ul className="max-w-xl space-y-1 text-sm">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <li key={k} className="flex gap-3">
            <span className="w-24 shrink-0 text-mist-700">{k}</span>
            <span className="text-mist-300">{v}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export async function SummaryBody({ m, matchId, locale }: { m: MatchRow; matchId: number; locale: SeoLocale }) {
  const s = STRINGS[locale];
  const rtl = locale === "fa" || locale === "ar";
  let detail: MatchDetail | null = null;
  let stale = false;
  try {
    const r = await getMatchDetail(matchId);
    detail = r.detail;
    stale = r.stale;
  } catch {
    detail = null; // page still renders with the fallback copy
  }
  const label = matchLabel(m);
  const watchUrl = `/matches/${m.id}`;

  const score =
    m.format === "vs" && m.home_score !== null && m.away_score !== null ? `${m.home_score}–${m.away_score}` : null;

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-6 py-8" dir={rtl ? "rtl" : "ltr"}>
      <div>
        <p className="text-xs uppercase tracking-wide text-mist-700">
          {detail?.league?.name ?? m.competition ?? ""} {score ? `· ${score}` : ""}
        </p>
        <h1 className="mt-1 font-display text-2xl text-mist-100">{s.title(label, score ?? "")}</h1>
        <p className="mt-3 text-sm leading-6 text-mist-300">
          {detail && !stale
            ? `${s[detail.status === "played" ? "played" : "live"]}${score ? `: ${score}` : ""}. ${label}${m.competition ? ` (${m.competition})` : ""}.`
            : s.noSummary}
        </p>
        <Link href={watchUrl} className="mt-4 inline-block rounded-lg bg-ion-500 px-4 py-2 text-sm font-semibold text-void-950 hover:bg-ion-400">
          {s.watch} — {s.summaryCta}
        </Link>
      </div>

      {detail && !stale && (
        <>
          <Timeline d={detail} locale={locale} />
          <StatsTable d={detail} locale={locale} />
          {detail.lineup.home?.players?.length || detail.lineup.away?.players?.length ? (
            <LineupPitch
              home={{ name: detail.home.name, lineup: detail.lineup.home }}
              away={{ name: detail.away.name, lineup: detail.lineup.away }}
              locale={locale}
            />
          ) : null}
          <H2H d={detail} locale={locale} />
          <Info d={detail} m={m} locale={locale} />
        </>
      )}
    </div>
  );
}
