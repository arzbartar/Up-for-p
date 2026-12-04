import type { Metadata } from "next";
import Link from "next/link";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { effectiveMatchStatus } from "@/lib/utils/matchStatus";
import { matchSlug } from "@/lib/utils/slug";
import { LANDING, hreflangAlternates, type LandingLocale } from "@/lib/i18n/landing";
import { GoogleSourcePromo } from "@/components/layout/GoogleSourcePromo";
import { LocalTime } from "./LocalTime";

function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || "https://example.com").replace(/\/$/, "");
}

export function landingMetadata(locale: LandingLocale): Metadata {
  const c = LANDING[locale];
  return {
    title: c.title,
    description: c.description,
    keywords: c.keywords,
    alternates: { canonical: `/${locale}`, languages: hreflangAlternates() },
    openGraph: { title: c.title, description: c.description, url: `/${locale}`, locale: c.ogLocale, type: "website" },
    twitter: { card: "summary_large_image", title: c.title, description: c.description },
  };
}

interface Row {
  id: string;
  title: string;
  format: "vs" | "event";
  home_team: string | null;
  away_team: string | null;
  competition: string | null;
  kickoff_at: string;
  status: "upcoming" | "live" | "ended";
}

async function loadMatches(): Promise<Row[]> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("arena_live_matches")
    .select("id, title, format, home_team, away_team, competition, kickoff_at, status")
    .in("status", ["upcoming", "live"])
    .order("kickoff_at", { ascending: true })
    .limit(20);
  return ((data ?? []) as Row[])
    .map((r) => ({ ...r, status: effectiveMatchStatus(r.status, r.kickoff_at) as Row["status"] }))
    .filter((r) => r.status !== "ended");
}

export async function LandingPage({ locale }: { locale: LandingLocale }) {
  const c = LANDING[locale];
  const matches = await loadMatches();
  const live = matches.filter((m) => m.status === "live");
  const upcoming = matches.filter((m) => m.status !== "live").slice(0, 12);
  const base = siteUrl();

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${base}/${locale}#webpage`,
        url: `${base}/${locale}`,
        name: c.title,
        description: c.description,
        inLanguage: c.htmlLang,
        isPartOf: { "@id": `${base}/#website` },
      },
      {
        "@type": "FAQPage",
        mainEntity: c.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
      },
      ...(matches.length
        ? [
            {
              "@type": "ItemList",
              itemListElement: matches.slice(0, 12).map((m, i) => ({
                "@type": "ListItem",
                position: i + 1,
                url: `${base}/matches/${m.id}/${matchSlug(m)}`,
                name: m.title,
              })),
            },
          ]
        : []),
    ],
  };

  const MatchItem = ({ m }: { m: Row }) => (
    <li>
      <Link
        href={`/matches/${m.id}/${matchSlug(m)}`}
        className="flex items-center justify-between gap-3 rounded-lg border border-void-700 bg-void-900/60 px-4 py-3 transition-colors hover:border-ion-500/40"
      >
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-mist-100">{m.title}</p>
          <p className="mt-0.5 text-xs text-mist-700">
            {m.competition ? `${m.competition} · ` : ""}
            <LocalTime iso={m.kickoff_at} lang={c.htmlLang} fallbackTz={c.timeZone} />
          </p>
        </div>
        <span className="shrink-0 text-xs font-medium text-ion-500">{c.watch} →</span>
      </Link>
    </li>
  );

  return (
    <div lang={c.htmlLang} dir={c.htmlLang === "fa" || c.htmlLang === "ar" ? "rtl" : "ltr"} className="mx-auto max-w-3xl space-y-10 px-6 py-10 md:py-14">
      {/* eslint-disable-next-line react/no-danger */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <header className="space-y-3">
        <h1 className="font-display text-3xl font-semibold text-mist-100 md:text-4xl">{c.h1}</h1>
        <p className="text-mist-500">{c.intro}</p>
      </header>

      {live.length > 0 && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 font-display text-sm uppercase tracking-widest text-signal-red">
            <span className="h-2 w-2 animate-pulse rounded-full bg-signal-red" /> {c.liveNow}
          </h2>
          <ul className="space-y-2">{live.map((m) => <MatchItem key={m.id} m={m} />)}</ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-display text-sm uppercase tracking-widest text-mist-700">{c.upcoming}</h2>
        {upcoming.length === 0 ? (
          <p className="text-sm text-mist-500">{c.noMatches}</p>
        ) : (
          <ul className="space-y-2">{upcoming.map((m) => <MatchItem key={m.id} m={m} />)}</ul>
        )}
        <Link href="/matches" className="inline-flex items-center gap-2 rounded-lg bg-ion-500 px-4 py-2 text-sm font-medium text-void-950 hover:bg-ion-400">
          {c.allMatches}
        </Link>
      </section>

      <section className="grid gap-3 md:grid-cols-3">
        {c.features.map((f) => (
          <div key={f.title} className="rounded-lg border border-void-700 bg-void-900/60 p-4">
            <h3 className="text-sm font-medium text-mist-100">{f.title}</h3>
            <p className="mt-1 text-xs text-mist-500">{f.text}</p>
          </div>
        ))}
      </section>

      {/* Preferred-source promo: Persian + English variants (fa and all
          other locales get their language's phrasing). */}
      {locale === "fa" ? (
        <div className="flex justify-center">
          <GoogleSourcePromo
            text="آرنا لایو را به منابع ترجیحی گوگل خود اضافه کنید"
            label="به منابع ترجیحی گوگل اضافه کنید"
            rtl
          />
        </div>
      ) : locale === "ar" ? (
        <div className="flex justify-center">
          <GoogleSourcePromo
            text="أضف أرينا لايف إلى مصادرك المفضلة على جوجل"
            label="أضف إلى المصادر المفضلة على جوجل"
            rtl
          />
        </div>
      ) : (
        <div className="flex justify-center">
          <GoogleSourcePromo
            text="Add Arena Live to your preferred sources on Google"
            label="Add to preferred sources on Google"
          />
        </div>
      )}

      <section className="space-y-3">
        <h2 className="font-display text-lg text-mist-100">{c.faqTitle}</h2>
        <div className="space-y-2">
          {c.faq.map((f) => (
            <details key={f.q} className="rounded-lg border border-void-700 bg-void-900/60 px-4 py-3">
              <summary className="cursor-pointer text-sm font-medium text-mist-100">{f.q}</summary>
              <p className="mt-2 text-sm text-mist-500">{f.a}</p>
            </details>
          ))}
        </div>
      </section>
      {c.seoText && (
        <section className="space-y-2 border-t border-void-700 pt-6">
          <h2 className="font-display text-sm uppercase tracking-widest text-mist-700">{c.h1}</h2>
          <p className="text-sm leading-7 text-mist-500">{c.seoText}</p>
        </section>
      )}
    </div>
  );
}
