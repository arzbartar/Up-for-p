import Link from "next/link";
import { LANDING_LOCALES } from "@/lib/i18n/landing";
import { SocialIcons } from "./SocialIcons";

const LEGAL_LINKS = [
  { href: "/competitions", label: "Leagues" },
  { href: "/teams", label: "Teams" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/imprint", label: "Imprint" },
  { href: "/dmca", label: "DMCA / Takedown" },
];

const LOCALE_LABEL: Record<string, string> = { de: "Deutsch", fr: "Français", es: "Español", it: "Italiano", nl: "Nederlands", pt: "Português", fa: "فارسی", ar: "العربية" };

export function SiteFooter() {
  return (
    <footer className="border-t border-void-700 px-6 pb-24 pt-6 text-xs text-mist-700 md:pb-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <nav className="flex flex-wrap gap-x-4 gap-y-1">
          {LEGAL_LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="hover:text-mist-300">
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex flex-wrap items-center gap-4">
          <nav className="flex flex-wrap gap-x-3 gap-y-1" aria-label="Languages">
            <Link href="/matches" hrefLang="en" className="hover:text-mist-300">English</Link>
            {LANDING_LOCALES.map((l) => (
              <Link key={l} href={`/${l}`} hrefLang={l} lang={l} className="hover:text-mist-300">
                {LOCALE_LABEL[l]}
              </Link>
            ))}
          </nav>
          <SocialIcons />
        </div>
      </div>
      {/* Google Preferred Sources: lets readers pin arenalive.ir in Top Stories.
          Official JS button; deeplink fallback if the library doesn't render. */}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <div google-add-preferred-source-btn data-lang="en"></div>
        <a
          href="https://www.google.com/preferences/source?q=arenalive.ir"
          target="_blank"
          rel="noreferrer"
          className="underline-offset-2 hover:text-mist-300 hover:underline"
        >
          ⭐ Add Arena Live as a preferred source on Google
        </a>
      </div>
      <p className="mt-3">© {new Date().getFullYear()} Arena Live · ArenaX Sports Streaming</p>
    </footer>
  );
}
