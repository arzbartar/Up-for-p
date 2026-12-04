"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Languages } from "lucide-react";
import { clsx } from "clsx";

// Language picker for the SEO landing locales. On a non-root page it links
// to the localized landing page of that language (full-site translation is
// limited to the landing + match mirrors, so the picker routes there);
// site chrome (nav, player) stays English by design.
const LANGS = [
  { code: "en", label: "English", native: "English", prefix: "" },
  { code: "fa", label: "Persian", native: "فارسی", prefix: "/fa" },
  { code: "ar", label: "Arabic", native: "العربية", prefix: "/ar" },
  { code: "de", label: "German", native: "Deutsch", prefix: "/de" },
  { code: "fr", label: "French", native: "Français", prefix: "/fr" },
  { code: "es", label: "Spanish", native: "Español", prefix: "/es" },
  { code: "it", label: "Italian", native: "Italiano", prefix: "/it" },
  { code: "nl", label: "Dutch", native: "Nederlands", prefix: "/nl" },
  { code: "pt", label: "Portuguese", native: "Português", prefix: "/pt" },
];

function currentLocale(pathname: string): string {
  const seg = pathname.split("/")[1];
  return LANGS.some((l) => l.code === seg && l.code !== "en") ? seg : "en";
}

export function LanguageSwitcher() {
  const pathname = usePathname() || "/";
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const active = currentLocale(pathname);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  // Where each language goes: from a locale landing, stay within that
  // locale; elsewhere the language's landing page is the entry point.
  const targetFor = (prefix: string) => {
    if (prefix === "") return pathname.startsWith("/matches") ? "/matches" : "/";
    return prefix;
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-xs text-mist-300 hover:text-mist-100 hover:border-void-600 transition-colors"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Languages size={14} strokeWidth={1.75} />
        {LANGS.find((l) => l.code === active)?.native ?? "English"}
      </button>

      {open && (
        <div className="absolute left-0 z-50 mt-1 w-44 rounded-xl border border-void-700 bg-void-900 p-1 shadow-xl">
          {LANGS.map((l) => (
            <Link
              key={l.code}
              href={targetFor(l.prefix)}
              onClick={() => setOpen(false)}
              className={clsx(
                "block rounded-lg px-3 py-2 text-sm transition-colors",
                l.code === active ? "bg-void-700 text-mist-100" : "text-mist-400 hover:bg-void-800 hover:text-mist-200"
              )}
              dir={l.code === "fa" || l.code === "ar" ? "rtl" : "ltr"}
            >
              {l.native}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
