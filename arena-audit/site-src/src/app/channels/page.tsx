import type { Metadata } from "next";
import Link from "next/link";
import ChannelsClient from "./ChannelsClient";
import { getSupabaseServerClient } from "@/lib/supabase/server";

// Server component: seeds the channel list into the SSR HTML (channel names
// + links Googlebot can crawl) and adds visible intro prose — the previous
// client-only listing rendered an empty shell (soft-404 trigger).
export const revalidate = 300;

export const metadata: Metadata = {
  title: "Live TV Channels — Watch Free Online in HD | Arena Live",
  description:
    "Browse all free live TV channels on Arena Live: sport, news, movies, series and kids channels streaming in HD 24/7 — plus live football matches with HD streams and live scores.",
  alternates: { canonical: "/channels" },
};

async function loadChannels(): Promise<ChannelRow[]> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return [];
  // SEO-first: 18+ and app-only channels ARE listed here (names crawl into
  // Google) — playback is gated client-side with "Available Only on App".
  const { data } = await supabase
    .from("arena_live_channels")
    .select("id, name, category, logo_url, show_on_site")
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .limit(500);
  return (data ?? []) as ChannelRow[];
}

type ChannelCategory =
  | "movies" | "series" | "music" | "news" | "sport" | "kids"
  | "documentary" | "entertainment" | "adult" | "other";
type ChannelRow = { id: string; name: string; category: ChannelCategory; logo_url: string | null; show_on_site: boolean | null };

export default async function ChannelsPage() {
  const initial = await loadChannels();
  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <a
        href="/app"
        className="mb-4 flex items-center gap-3 rounded-xl border border-[#22C55E]/40 bg-[#22C55E]/10 px-4 py-3 text-sm text-mist-100 transition-colors hover:bg-[#22C55E]/20"
      >
        <span className="text-lg">📺</span>
        <span>
          <b>Best experience is in the app</b> — native HD player, quality selection, subtitles and
          Premium channels.{" "}
          <span className="font-bold text-[#22C55E]">Download the app →</span>
        </span>
      </a>
      <h1 className="font-display text-2xl text-mist-100">Live TV Channels — Free Online Streaming</h1>
      <p className="mt-2 text-sm leading-relaxed text-mist-300">
        Watch free live TV channels online in HD on Arena Live — sport, news, movies, series, kids and
        documentary channels, streaming 24/7 in your browser with no app install and no subscription.
        Every channel page includes its HD stream; for live football also check the{" "}
        <Link href="/matches" className="text-ion-500 hover:underline">today&apos;s matches</Link> and{" "}
        <Link href="/results" className="text-ion-500 hover:underline">live scores</Link>.
      </p>
      <div className="mt-4">
        <ChannelsClient initialChannels={initial.map((c) => ({ ...c, show_on_site: c.show_on_site ?? true }))} />
      </div>
      <p className="mt-6 text-xs leading-relaxed text-mist-700">
        Arena Live is a free sports streaming and live-TV directory. All channels are publicly available
        satellite feeds. Each channel name also has a dedicated landing page — for example{" "}
        <Link href="/channels/tag/bein-sports" className="hover:text-mist-300">Bein Sports live</Link> — with
        more details about the stream.
      </p>
    </div>
  );
}
