import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils/slug";
import { siteTagCopy } from "@/lib/data/channelTags";

// SEO landing pages for channel-name searches ("bein sports live",
// "پخش شبکه bein sports"). Each active channel gets a tag page listing it
// and its sibling channels, with real internal links into the watch pages.
// Tag pages are the WordPress-style keyword targets the admin asked for.

export const revalidate = 900;

interface TagChannel {
  id: string;
  name: string;
  category: string;
  logo_url: string | null;
}

async function loadChannels(): Promise<TagChannel[]> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("arena_live_channels")
    .select("id, name, category, logo_url")
    .eq("is_active", true)
    .neq("category", "adult")
    .order("sort_order", { ascending: true })
    .limit(500);
  return (data ?? []) as TagChannel[];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const channels = await loadChannels();
  const primary = channels.find((c) => slugify(c.name) === slug);
  if (!primary) return { title: "Not found | Arena Live", robots: { index: false, follow: true } };

  const copy = siteTagCopy(primary.name);
  return {
    title: copy.title,
    description: copy.description,
    keywords: copy.keywords,
    alternates: { canonical: `/channels/tag/${slug}` },
    openGraph: { title: copy.title, description: copy.description, url: `/channels/tag/${slug}`, type: "website" },
  };
}

export default async function ChannelTagPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const channels = await loadChannels();
  const primary = channels.find((c) => slugify(c.name) === slug);
  if (!primary) notFound();

  const related = channels.filter((c) => c.id !== primary.id).slice(0, 23);
  const copy = siteTagCopy(primary.name);

  return (
    <div className="mx-auto max-w-3xl px-6 py-10 space-y-8">
      <header className="space-y-3">
        <h1 className="font-display text-2xl text-mist-100 md:text-3xl">{copy.h1}</h1>
        <p className="text-sm leading-relaxed text-mist-400">{copy.intro}</p>
      </header>

      <section className="space-y-3">
        <h2 className="font-display text-sm uppercase tracking-widest text-mist-700">{copy.watchTitle}</h2>
        <Link
          href={`/channels/${primary.id}`}
          className="flex items-center gap-4 rounded-xl border border-ion-500/30 bg-ion-500/5 px-4 py-4 transition-colors hover:border-ion-500/60"
        >
          {primary.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={primary.logo_url} alt={`${primary.name} channel logo`} className="h-14 w-14 shrink-0 rounded-xl object-cover bg-void-800" />
          ) : (
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-void-800 text-mist-500">▶</div>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-mist-100">{primary.name}</p>
            <p className="mt-0.5 text-xs text-ion-500">{copy.watchCta} →</p>
          </div>
        </Link>
      </section>

      {related.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-sm uppercase tracking-widest text-mist-700">{copy.moreTitle}</h2>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {related.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/channels/${c.id}`}
                  className="flex items-center gap-2 rounded-lg border border-void-700 bg-void-900/60 px-3 py-2 text-xs text-mist-300 transition-colors hover:border-ion-500/40"
                >
                  <span className="min-w-0 truncate">{c.name}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/channels" className="inline-block text-xs text-ion-500 hover:underline">
            {copy.allChannels} →
          </Link>
        </section>
      )}

      <section className="space-y-2 border-t border-void-700 pt-6 text-sm leading-relaxed text-mist-500">
        <p>{copy.footer}</p>
        <p>
          <Link href="/matches" className="text-ion-500 hover:underline">
            Live football matches
          </Link>{" "}
          ·{" "}
          <Link href="/results" className="text-ion-500 hover:underline">
            Results &amp; live scores
          </Link>
        </p>
      </section>
    </div>
  );
}
