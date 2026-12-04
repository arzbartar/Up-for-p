import Link from "next/link";
import { competitionUrl, teamUrl } from "@/lib/utils/slug";

// Server-rendered SEO text block for live/upcoming match pages. Built purely
// from the match's own data at render time — nothing the admin types — so
// every page gets real, visible, crawlable content with internal links to
// the competition and team pages. Deliberately VISIBLE (regular prose under
// the player): hidden keyword text is a manual-action risk and adds nothing
// that visible text doesn't.
//
// Locale variants: canonical English here; /ar and /fa mirror pages pass
// locale="ar" | "fa" for translated phrasing (dir=rtl handled too).

type SeoLocale = "en" | "ar" | "fa";

interface SeoStrings {
  liveNow: string;
  soon: string;
  inThe: string;
  watchCta: string;
  venue: (v: string) => string;
  matchesLabel: string;
  archiveLabel: string;
}

const STRINGS: Record<SeoLocale, SeoStrings> = {
  en: {
    liveNow: "is streaming live right now",
    soon: "is coming up soon",
    inThe: "in the",
    watchCta:
      ". Watch the match live online in HD — streaming is free on Arena Live, no sign-up required to watch.",
    venue: (v) => `The match is played at ${v}.`,
    matchesLabel: "today's matches",
    archiveLabel: "match archive",
  },
  ar: {
    liveNow: "يُبثّ الآن مباشرة",
    soon: "قادمة قريباً",
    inThe: "في",
    watchCta:
      ". شاهد المباراة بث مباشر أون لاين بجودة HD — البث مجاني على أرينا لايف، دون الحاجة إلى تسجيل.",
    venue: (v) => `تُقام المباراة على ${v}.`,
    matchesLabel: "مباريات اليوم",
    archiveLabel: "أرشيف المباريات",
  },
  fa: {
    liveNow: "همین حالا در حال پخش زنده است",
    soon: "به‌زودی برگزار می‌شود",
    inThe: "در",
    watchCta:
      ". بازی را زنده و با کیفیت HD آنلاین تماشا کنید — پخش در آرنا لایو رایگان است و برای تماشا نیازی به ثبت‌نام نیست.",
    venue: (v) => `این بازی در ${v} برگزار می‌شود.`,
    matchesLabel: "بازی‌های امروز",
    archiveLabel: "آرشیو بازی‌ها",
  },
};

const LOCALE_TAG: Record<SeoLocale, string> = { en: "en-GB", ar: "ar", fa: "fa" };
const LOCALE_TZ: Record<SeoLocale, string> = { en: "UTC", ar: "Asia/Riyadh", fa: "Asia/Tehran" };

function fmtWhen(kickoffAt: string, status: string, locale: SeoLocale): string {
  const s = STRINGS[locale];
  if (status === "live") return s.liveNow;
  const d = new Date(kickoffAt);
  if (isNaN(d.getTime())) return s.soon;
  const when = d.toLocaleString(LOCALE_TAG[locale], {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: LOCALE_TZ[locale],
    timeZoneName: "short",
  });
  if (locale === "ar") return `تنطلق المباراة في ${when}`;
  if (locale === "fa") return `ساعت ${when} شروع می‌شود`;
  return `kicks off on ${when}`;
}

export function MatchSeoBlock({
  m,
  locale = "en",
}: {
  m: {
    format: "vs" | "event";
    title: string;
    home_team: string | null;
    away_team: string | null;
    competition: string | null;
    venue_name: string | null;
    venue_locality: string | null;
    venue_country: string | null;
    kickoff_at: string;
    status: string;
  };
  locale?: SeoLocale;
}) {
  const s = STRINGS[locale];
  const label =
    m.format === "event"
      ? m.title
      : [m.home_team, m.away_team].filter(Boolean).join(" vs ") || m.title;

  const linkCls = "text-ion-500 underline-offset-2 hover:underline";
  const rtl = locale !== "en";
  const sentences: React.ReactNode[] = [];

  // Sentence 1: what/when + competition link.
  const comp = m.competition?.trim();
  sentences.push(
    <>
      {label} {fmtWhen(m.kickoff_at, m.status, locale)}
      {comp && (
        <>
          {" "}
          {s.inThe}{" "}
          <Link href={competitionUrl(comp)} className={linkCls}>
            {comp}
          </Link>
        </>
      )}
      {s.watchCta}
    </>
  );

  // Sentence 2: team links (only for vs-format matches with both sides).
  if (m.format === "vs" && m.home_team && m.away_team) {
    const home = (
      <Link href={teamUrl(m.home_team)} className={linkCls}>
        {m.home_team}
      </Link>
    );
    const away = (
      <Link href={teamUrl(m.away_team)} className={linkCls}>
        {m.away_team}
      </Link>
    );
    if (locale === "ar") {
      sentences.push(<>تابع كل مباريات {home} و{away} — الجدول الكامل والنتائج والمباريات القادمة — هنا على أرينا لايف.</>);
    } else if (locale === "fa") {
      sentences.push(<>همه بازی‌های {home} و {away} — برنامه کامل، نتایج و بازی‌های پیش‌رو — را همین‌جا در آرنا لایو دنبال کنید.</>);
    } else {
      sentences.push(
        <>
          Follow every matchday of {home} and {away}, including full schedules,
          results and upcoming fixtures, right here on Arena Live.
        </>
      );
    }
  }

  // Sentence 3: venue (when the admin recorded one).
  const venueParts = [m.venue_name, m.venue_locality, m.venue_country].filter(Boolean);
  if (venueParts.length > 0) {
    sentences.push(s.venue(venueParts.join(", ")));
  }

  // Sentence 4: what the page offers + internal links.
  sentences.push(
    <>
      {locale === "ar" && <>في هذه الصفحة: البث المباشر، والدردشة الحية مع المشجعين، وملخص كامل بعد صافرة النهاية. تصفح </>}
      {locale === "fa" && <>در این صفحه: پخش زنده، چت زنده با هواداران، و پس از پایان بازی گزارش کامل و های‌لایت. ببینید </>}
      {locale === "en" && <>On this page you get the live stream, live chat with other fans, and a full recap with highlights once the final whistle blows. Browse </>}
      <Link href="/matches" className={linkCls}>
        {s.matchesLabel}
      </Link>
      {locale === "ar" && <> و </>}
      {locale === "fa" && <> و </>}
      {locale === "en" && <> or the </>}
      <Link href="/archive" className={linkCls}>
        {s.archiveLabel}
      </Link>
      {locale === "ar" && <> لكل المباريات التي غطيناها.</>}
      {locale === "fa" && <> برای همه بازی‌های پوشش‌داده‌شده.</>}
      {locale === "en" && <> for every game we have covered.</>}
    </>
  );

  return (
    <section
      dir={rtl ? "rtl" : "ltr"}
      lang={LOCALE_TAG[locale]}
      className="mx-auto max-w-3xl px-6 pb-8 space-y-3 text-sm leading-relaxed text-mist-400"
      aria-label="About this match"
    >
      {sentences.map((x, i) => (
        <p key={i}>{x}</p>
      ))}
    </section>
  );
}
