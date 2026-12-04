import type { MetadataRoute } from "next";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { matchSlug } from "@/lib/utils/slug";
import { LANDING_LOCALES } from "@/lib/i18n/landing";
import { listCompetitions, listTeams } from "@/lib/data/taxonomy";
import { slugify } from "@/lib/utils/slug";

function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || "https://example.com").replace(/\/$/, "");
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const languages: Record<string, string> = { en: `${base}/matches`, "x-default": `${base}/matches` };
  for (const l of LANDING_LOCALES) languages[l] = `${base}/${l}`;

  const staticEntries: MetadataRoute.Sitemap = [
    { url: `${base}/matches`, changeFrequency: "hourly", priority: 1, alternates: { languages } },
    ...LANDING_LOCALES.map((l) => ({
      url: `${base}/${l}`,
      changeFrequency: "hourly" as const,
      priority: 0.9,
      alternates: { languages },
    })),
    { url: `${base}/archive`, changeFrequency: "daily", priority: 0.9 },
    { url: `${base}/competitions`, changeFrequency: "daily", priority: 0.8 },
    { url: `${base}/teams`, changeFrequency: "daily", priority: 0.7 },
    { url: `${base}/channels`, changeFrequency: "daily", priority: 0.9 },
    { url: `${base}/results`, changeFrequency: "hourly", priority: 0.8 },
    { url: `${base}/how-it-works`, changeFrequency: "monthly", priority: 0.3 },
    { url: `${base}/donate`, changeFrequency: "monthly", priority: 0.2 },
    { url: `${base}/privacy`, changeFrequency: "yearly", priority: 0.1 },
    { url: `${base}/imprint`, changeFrequency: "yearly", priority: 0.1 },
    { url: `${base}/terms`, changeFrequency: "yearly", priority: 0.1 },
    { url: `${base}/dmca`, changeFrequency: "yearly", priority: 0.1 },
  ];

  const supabase = getSupabaseServerClient();
  if (!supabase) return staticEntries;

  const { data } = await supabase
    .from("arena_live_matches")
    .select("id, format, title, home_team, away_team, kickoff_at")
    .eq("status", "ended")
    .not("recap", "is", null)
    .order("kickoff_at", { ascending: false })
    .limit(1000);

  type Row = { id: string; format: "vs" | "event"; title: string; home_team: string | null; away_team: string | null; kickoff_at: string };
  const archiveEntries: MetadataRoute.Sitemap = ((data ?? []) as Row[]).map((m) => ({
    url: `${base}/matches/${m.id}/${matchSlug(m)}`,
    lastModified: m.kickoff_at,
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  // Live + upcoming match pages: what people actually search for on match day.
  const { data: upcoming } = await supabase
    .from("arena_live_matches")
    .select("id, format, title, home_team, away_team, kickoff_at")
    .in("status", ["upcoming", "live"])
    .order("kickoff_at", { ascending: true })
    .limit(200);
  const upcomingEntries: MetadataRoute.Sitemap = ((upcoming ?? []) as Row[]).flatMap((m) => {
    const slug = `${base}/matches/${m.id}/${matchSlug(m)}`;
    return [
      { url: slug, lastModified: new Date(), changeFrequency: "hourly" as const, priority: 0.8 },
      // Arabic + Persian mirrors (translated SEO prose, canonical → English).
      { url: `${base}/ar/matches/${m.id}/${matchSlug(m)}`, lastModified: new Date(), changeFrequency: "hourly" as const, priority: 0.5 },
      { url: `${base}/fa/matches/${m.id}/${matchSlug(m)}`, lastModified: new Date(), changeFrequency: "hourly" as const, priority: 0.5 },
    ];
  });

  const { data: channels } = await supabase
    .from("arena_live_channels")
    .select("id, name, category")
    .eq("is_active", true)
    .neq("category", "adult")
    .limit(1000);
  // SEO tag landing pages per channel ("bein sports live", ...).
  const channelTagEntries: MetadataRoute.Sitemap = ((channels ?? []) as { name: string }[])
    .map((c) => ({ url: `${base}/channels/tag/${slugify(c.name)}`, changeFrequency: "weekly" as const, priority: 0.6 }));
  const channelEntries: MetadataRoute.Sitemap = ((channels ?? []) as { id: string }[]).map((c) => ({
    url: `${base}/channels/${c.id}`,
    changeFrequency: "daily",
    priority: 0.7,
  }));

  // Competition + team landing pages. Only ones with 2+ matches: single-
  // match pages are noindex (thin), so listing them would just waste crawl.
  const [competitions, teams] = await Promise.all([listCompetitions(), listTeams()]);
  const competitionEntries: MetadataRoute.Sitemap = competitions
    .filter((c) => c.matchCount >= 2)
    .map((c) => ({ url: `${base}/competitions/${c.slug}`, lastModified: c.lastKickoff, changeFrequency: "daily", priority: 0.8 }));
  const teamEntries: MetadataRoute.Sitemap = teams
    .filter((t) => t.matchCount >= 2)
    .map((t) => ({ url: `${base}/teams/${t.slug}`, lastModified: t.lastKickoff, changeFrequency: "daily", priority: 0.7 }));

  // Dedicated watch pages for hosted highlight clips — each is a real
  // watch page; including them lets Google pair the VideoObject with a page
  // where the video IS the primary content.
  const { data: videos } = await supabase
    .from("arena_live_videos")
    .select("id, created_at")
    .order("created_at", { ascending: false })
    .limit(500);
  const videoEntries: MetadataRoute.Sitemap = ((videos ?? []) as { id: string; created_at: string }[]).map((v) => ({
    url: `${base}/video/${v.id}`,
    lastModified: v.created_at,
    changeFrequency: "monthly" as const,
    priority: 0.6,
  }));

  return [
    ...staticEntries,
    ...upcomingEntries,
    ...competitionEntries,
    ...teamEntries,
    ...channelEntries,
    ...channelTagEntries,
    ...archiveEntries,
    ...videoEntries,
  ];
}
