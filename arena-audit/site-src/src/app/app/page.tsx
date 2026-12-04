import type { Metadata } from "next";
import Link from "next/link";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const revalidate = 300;

export const metadata: Metadata = {
  title: "Download the Arena Live App — Android & Android TV",
  description:
    "Download the free Arena Live app for Android phones, tablets and Android TV. Watch live sports in HD, all channels, in 3 languages. Small APK, instant install.",
  alternates: { canonical: "/app" },
};

interface DownloadLink {
  id: string;
  label: string;
  url: string;
  notes: string | null;
  sort_order: number;
  is_active: boolean;
}

export default async function AppDownloadPage() {
  const supabase = getSupabaseServerClient();
  let links: DownloadLink[] = [];
  if (supabase) {
    const { data } = await supabase
      .from("arena_live_download_links")
      .select("id, label, url, notes, sort_order, is_active")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .limit(10);
    links = (data ?? []) as DownloadLink[];
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="font-display text-3xl font-bold text-mist-100">
        📲 Get the Arena Live App
      </h1>
      <p className="mt-3 text-mist-300">
        Watch every match in the app: native HD player, all channels, quality
        selection, subtitles and 3 languages (English / فارسی / العربية).
      </p>

      <div className="mt-8 space-y-3">
        {links.length === 0 && (
          <div className="rounded-xl border border-void-700 bg-void-900 p-6 text-sm text-mist-500">
            Download links are being prepared — check back shortly.
          </div>
        )}
        {links.map((l) => (
          <a
            key={l.id}
            href={l.url}
            className="block rounded-xl border border-[#22C55E]/40 bg-[#22C55E]/10 px-5 py-4 transition-colors hover:bg-[#22C55E]/20"
          >
            <p className="font-semibold text-mist-100">⬇️ {l.label}</p>
            {l.notes && <p className="mt-1 text-xs text-mist-500">{l.notes}</p>}
          </a>
        ))}
      </div>

      <div className="mt-10 rounded-xl border border-void-700 bg-void-900 p-6">
        <h2 className="font-display text-sm uppercase tracking-widest text-mist-700">
          Why the app?
        </h2>
        <ul className="mt-3 space-y-2 text-sm text-mist-300">
          <li>⚡ Native player — faster startup, quality selector, subtitles</li>
          <li>📺 All channels with categories — including 18+ with Premium</li>
          <li>🎁 Invite friends → 1 month Premium free (10 active referrals)</li>
          <li>💳 Or unlock 3 months of Premium for just $2 (crypto)</li>
        </ul>
      </div>

      {/* GitHub releases page — official update source */}
      <a
        href="https://github.com/arzbartar/arenalive-app/releases"
        target="_blank"
        rel="noopener noreferrer"
        className="mt-6 flex items-center gap-4 rounded-xl border border-void-700 bg-void-900 px-5 py-4 transition-colors hover:bg-void-800"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png" alt="GitHub" className="h-8 w-8" />
        <span>
          <span className="block font-semibold text-mist-100">GitHub Releases</span>
          <span className="block text-xs text-mist-500">Official releases &amp; update source — report issues, track versions</span>
        </span>
        <span className="mr-auto text-mist-500">→</span>
      </a>

      {/* Feedback / bug report */}
      <div className="mt-6 rounded-xl border border-void-700 bg-void-900 p-6">
        <h2 className="font-display text-sm uppercase tracking-widest text-mist-700">
          Feedback &amp; Bug Reports
        </h2>
        <p className="mt-2 text-sm text-mist-300">
          Found a bug, a broken stream, or have an idea? Tell us — every report makes Arena Live better.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <a
            href="https://github.com/arzbartar/arenalive-app/issues/new"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-[#8B5CF6]/40 bg-[#8B5CF6]/10 px-4 py-2 text-sm font-semibold text-mist-100 transition-colors hover:bg-[#8B5CF6]/20"
          >
            🐛 Report on GitHub
          </a>
          <a
            href="https://t.me/khabfo"
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-void-700 bg-void-800 px-4 py-2 text-sm font-semibold text-mist-100 transition-colors hover:bg-void-700"
          >
            💬 Contact on Telegram
          </a>
        </div>
      </div>

      <p className="mt-8 text-center text-xs text-mist-700">
        <Link href="/" className="underline hover:text-mist-500">
          ← Back to arenalive.ir
        </Link>
      </p>
    </main>
  );
}
