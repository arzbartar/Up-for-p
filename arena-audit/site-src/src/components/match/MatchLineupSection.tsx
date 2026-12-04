import Link from "next/link";
import { getMatchDetail } from "@/lib/fotmob/detail";
import { LineupPitch } from "@/components/match/LineupPitch";

// Server-rendered line-up section shown UNDER the live stream player on the
// match page. Renders nothing at all when the match has no fotmob_id or the
// worker has no line-up data — the watch experience is never disturbed.
// Live data freshness comes from the worker (60s cache while in-play).

export async function MatchLineupSection({
  fotmobId,
  matchLabel,
  homeName,
  awayName,
  locale = "en",
  matchId,
}: {
  fotmobId: number;
  matchLabel: string;
  homeName: string;
  awayName: string;
  locale?: "en" | "fa" | "ar";
  matchId: string;
}) {
  let detail = null;
  let stale = false;
  try {
    const r = await getMatchDetail(fotmobId);
    detail = r.detail;
    stale = r.stale;
  } catch {
    return null; // lineup is a bonus section — a data failure must NEVER break the match page
  }
  if (!detail || stale) return null;
  const hasLineup = Boolean(detail.lineup.home?.players?.length || detail.lineup.away?.players?.length);
  if (!hasLineup) return null;

  const rtl = locale === "fa" || locale === "ar";
  const strings = {
    en: { title: "Line-ups", more: "Full stats & summary →" },
    fa: { title: "ترکیب دو تیم", more: "آمار کامل و خلاصه‌ی بازی ←" },
    ar: { title: "التشكيل", more: "الإحصائيات والملخص الكامل ←" },
  }[locale];

  return (
    <section className="mx-auto max-w-7xl px-6 pb-8" dir={rtl ? "rtl" : "ltr"}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-display text-lg text-mist-100">{strings.title}</h2>
        <Link href={`/matches/${matchId}/summary`} className="text-xs text-ion-500 hover:text-ion-400 hover:underline">
          {strings.more}
        </Link>
      </div>
      <LineupPitch
        home={{ name: homeName || detail.home.name, lineup: detail.lineup.home }}
        away={{ name: awayName || detail.away.name, lineup: detail.lineup.away }}
        locale={locale}
        homeLogo={detail.home.id ? `https://images.fotmob.com/image_resources/logo/teamlogo/${detail.home.id}_small.png` : null}
        awayLogo={detail.away.id ? `https://images.fotmob.com/image_resources/logo/teamlogo/${detail.away.id}_small.png` : null}
      />
    </section>
  );
}
