import type { MetadataRoute } from "next";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { matchSlug } from "@/lib/utils/slug";

function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || "https://example.com").replace(/\/$/, "");
}

/**
 * Google Video Sitemap for UPCOMING + LIVE match pages.
 *
 * Why: video results surface in the Google Video carousel when the page
 * declares a VideoObject. A match page with NO video yet (upcoming) can
 * still be indexed as a "broadcast" video entry: BroadcastEvent inside a
 * VideoObject with isLiveBroadcast + a scheduled start date makes Google
 * show the match page in video results for queries like
 * "x vs y live stream" — often hours BEFORE kickoff, exactly when search
 * volume spikes. This is the legitimate way to get that carousel slot
 * (no fake redirect chains — our page IS the watch page).
 *
 * Format: https://developers.google.com/search/docs/crawling-indexing/sitemaps/video-sitemaps
 * Required tags per entry: <loc>, <video:video> with <video:thumbnail_loc>,
 * <video:title>, <video:description>, <video:player_loc> (or content_loc),
 * and either <video:publication_date> / live-ness info.
 */
export const dynamic = "force-dynamic";

type Row = { id: string; format: "vs" | "event"; title: string; home_team: string | null; away_team: string | null; competition: string | null; kickoff_at: string; status: string; thumbnail_url: string | null };

export async function GET(): Promise<Response> {
  const base = siteUrl();
  const supabase = getSupabaseServerClient();
  let rows: Row[] = [];
  if (supabase) {
    const { data } = await supabase
      .from("arena_live_matches")
      .select("id, format, title, home_team, away_team, competition, kickoff_at, status, thumbnail_url")
      .in("status", ["upcoming", "live"])
      // Kickoff window: everything from now to +3 days — keeps the file
      // focused on searchable fixtures, not weeks-out placeholders.
      .gte("kickoff_at", new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString())
      .lte("kickoff_at", new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString())
      .order("kickoff_at", { ascending: true })
      .limit(200);
    rows = (data ?? []) as Row[];
  }

  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const thumb = (m: Row) =>
    m.thumbnail_url && /^https?:\/\//i.test(m.thumbnail_url)
      ? esc(m.thumbnail_url)
      : esc(`${base}/og-image.png`);

  const entries = rows
    .map((m) => {
      const loc = `${base}/matches/${m.id}/${matchSlug(m)}`;
      const label = m.format === "vs" && m.home_team && m.away_team ? `${m.home_team} vs ${m.away_team}` : m.title;
      const isLive = m.status === "live";
      const title = isLive ? `${label} — Live Stream` : `${label} Live Stream & Kick-off Time`;
      const description = `Watch ${label} live${m.competition ? ` — ${m.competition}` : ""}. Live stream, kick-off time and live score on Arena Live.`;
      const start = new Date(m.kickoff_at).toISOString();
      const end = new Date(new Date(m.kickoff_at).getTime() + 2 * 60 * 60 * 1000).toISOString();
      return `  <url>
    <loc>${esc(loc)}</loc>
    <video:video>
      <video:thumbnail_loc>${thumb(m)}</video:thumbnail_loc>
      <video:title>${esc(title)}</video:title>
      <video:description>${esc(description)}</video:description>
      <video:player_loc>${esc(loc)}?embed=1</video:player_loc>
      <video:publication_date>${start}</video:publication_date>
      <video:family_friendly>yes</video:family_friendly>
      <video:live>${isLive ? "yes" : "no"}</video:live>
      <video:uploader info="${esc(base)}">Arena Live</video:uploader>
    </video:video>
  </url>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">
${entries}
</urlset>`;

  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=600" },
  });
}
