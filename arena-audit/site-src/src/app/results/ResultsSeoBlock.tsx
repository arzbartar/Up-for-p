import Link from "next/link";
import { competitionUrl } from "@/lib/utils/slug";

// Server-rendered SEO prose for /results. The page body is a client
// component (live scores), so this visible block is the crawler-reliable
// text: what the page offers, today's competitions as internal links, and
// pointers to matches/archive. Mirrors /ar/results and /fa/results reuse it
// via the middleware locale header.

type Locale = "en" | "ar" | "fa";

const COPY: Record<Locale, { h2: string; intro: string; comps: string; offers: React.ReactNode }> = {
  en: {
    h2: "Football results & live scores",
    intro:
      "Live scores and results for every major competition — updated as the goals happen. Tap any league to expand its matches, or open a match for the stream, line-ups and live chat.",
    comps: "Competitions covered today",
    offers: (
      <>
        Looking for a game that already started or ended? The{" "}
        <Link href="/archive" className="text-ion-500 underline-offset-2 hover:underline">
          match archive
        </Link>{" "}
        has every recap with highlights, and{" "}
        <Link href="/matches" className="text-ion-500 underline-offset-2 hover:underline">
          today&apos;s matches
        </Link>{" "}
        lists every upcoming kickoff with its stream link.
      </>
    ),
  },
  ar: {
    h2: "نتائج المباريات والنتيجة المباشرة",
    intro:
      "نتائج مباشرة لكل المسابقات الكبرى — تُحدَّث لحظة تسجيل الأهداف. اختر الدوري لعرض مبارياته، أو افتح صفحة المباراة للبث المباشر والدردشة.",
    comps: "المسابقات المغطاة اليوم",
    offers: (
      <>
        تبحث عن مباراة انتهت؟{" "}
        <Link href="/archive" className="text-ion-500 underline-offset-2 hover:underline">
          أرشيف المباريات
        </Link>{" "}
        يضم كل الملخصات، و{" "}
        <Link href="/matches" className="text-ion-500 underline-offset-2 hover:underline">
          مباريات اليوم
        </Link>{" "}
        تعرض كل المباريات القادمة مع روابط البث.
      </>
    ),
  },
  fa: {
    h2: "نتایج زنده فوتبال",
    intro:
      "نتایج زنده همه مسابقات بزرگ — به‌محض گل به‌روز می‌شود. روی هر لیگ بزنید تا بازی‌هایش باز شود، یا صفحه بازی را برای پخش زنده و چت باز کنید.",
    comps: "مسابقات پوشش‌داده‌شده امروز",
    offers: (
      <>
        دنبال بازی‌ای هستید که تمام شده؟{" "}
        <Link href="/archive" className="text-ion-500 underline-offset-2 hover:underline">
          آرشیو بازی‌ها
        </Link>{" "}
        همه گزارش‌ها و های‌لایت‌ها را دارد و{" "}
        <Link href="/matches" className="text-ion-500 underline-offset-2 hover:underline">
          بازی‌های امروز
        </Link>{" "}
        تک‌تک بازی‌های پیش‌رو با لینک پخش را.
      </>
    ),
  },
};

export function ResultsSeoBlock({
  comps,
  locale = "en",
}: {
  comps: { name: string; count: number }[];
  locale?: Locale;
}) {
  const c = COPY[locale] ?? COPY.en;
  const rtl = locale !== "en";
  const top = comps.filter((x) => x.count > 0).slice(0, 8);

  return (
    <section
      dir={rtl ? "rtl" : "ltr"}
      className="mx-auto max-w-5xl px-6 pb-8 space-y-3 text-sm leading-relaxed text-mist-400"
      aria-label="About these results"
    >
      <h2 className="font-display text-sm uppercase tracking-widest text-mist-700">{c.h2}</h2>
      <p>{c.intro}</p>
      {top.length > 0 && (
        <p>
          {c.comps}:{" "}
          {top.map((x, i) => (
            <span key={x.name}>
              {i > 0 && (rtl ? "، " : ", ")}
              <Link href={competitionUrl(x.name)} className="text-ion-500 underline-offset-2 hover:underline">
                {x.name}
              </Link>
            </span>
          ))}
          .
        </p>
      )}
      <p>{c.offers}</p>
    </section>
  );
}
