import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Search } from "lucide-react";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { matchLabel } from "@/lib/data/match";
import { matchSlug } from "@/lib/utils/slug";
import { Card, EmptyState, Badge } from "@/components/ui/Primitives";

const PAGE_SIZE = 12;

interface ArchivedMatch {
  id: string;
  title: string;
  format: "vs" | "event";
  home_team: string | null;
  away_team: string | null;
  competition: string | null;
  kickoff_at: string;
  home_score: number | null;
  away_score: number | null;
  recap: string | null;
  thumbnail_url: string | null;
}

type SearchParams = { q?: string; from?: string; to?: string; page?: string };

async function getArchivedMatches(params: SearchParams): Promise<{ matches: ArchivedMatch[]; total: number }> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return { matches: [], total: 0 };

  const page = Math.max(1, parseInt(params.page ?? "1", 10) || 1);
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  let query = supabase
    .from("arena_live_matches")
    .select("id, title, format, home_team, away_team, competition, kickoff_at, home_score, away_score, recap, thumbnail_url", {
      count: "exact",
    })
    .eq("status", "ended")
    .not("recap", "is", null);

  const q = params.q?.trim();
  if (q) {
    const like = `%${q.replace(/[%_]/g, "")}%`;
    query = query.or(`title.ilike.${like},home_team.ilike.${like},away_team.ilike.${like},competition.ilike.${like}`);
  }
  if (params.from) query = query.gte("kickoff_at", `${params.from}T00:00:00.000Z`);
  if (params.to) query = query.lte("kickoff_at", `${params.to}T23:59:59.999Z`);

  const { data, count } = await query.order("kickoff_at", { ascending: false }).range(from, to);

  return { matches: (data ?? []) as ArchivedMatch[], total: count ?? 0 };
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<SearchParams> }): Promise<Metadata> {
  const params = await searchParams;
  const isFiltered = Boolean(params.q || params.from || params.to);
  const page = Math.max(1, parseInt(params.page ?? "1", 10) || 1);

  const description =
    "Full-time scores, highlight videos, and recaps from past matches — Bundesliga, La Liga, and more. Browse results or sign up free to watch the next one live.";

  // Search/filter combinations are near-infinite and mostly thin/duplicate
  // slices of the same underlying list, so they're kept out of the index
  // (noindex) while still letting crawlers follow links through them to the
  // individual match pages, which ARE meant to be indexed.
  if (isFiltered) {
    return {
      title: "Match Archive & Recaps | Arena Live",
      description,
      alternates: { canonical: "/archive" },
      robots: { index: false, follow: true },
    };
  }

  return {
    title: page > 1 ? `Match Archive & Recaps — Page ${page} | Arena Live` : "Match Archive & Recaps | Arena Live",
    description,
    alternates: { canonical: page > 1 ? `/archive?page=${page}` : "/archive" },
  };
}

// Public + server-rendered on purpose (no "use client"): this is the one
// section of the site meant to be indexed by search engines, so the recap
// content needs to be in the initial HTML response, not fetched client-side
// after the page loads. Search/filters use a plain GET form so they work
// (and are followable) with zero client JS.
export const revalidate = 300;

export default async function ArchivePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const page = Math.max(1, parseInt(params.page ?? "1", 10) || 1);
  const { matches, total } = await getArchivedMatches(params);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function pageHref(p: number) {
    const sp = new URLSearchParams();
    if (params.q) sp.set("q", params.q);
    if (params.from) sp.set("from", params.from);
    if (params.to) sp.set("to", params.to);
    if (p > 1) sp.set("page", String(p));
    const qs = sp.toString();
    return `/archive${qs ? `?${qs}` : ""}`;
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-8 space-y-6">
      <div>
        <h1 className="font-display text-2xl text-mist-100">Match Archive</h1>
        <p className="mt-1 text-sm text-mist-700">Full-time scores, highlights, and recaps from past matches on Arena Live.</p>
      </div>

      <form method="GET" action="/archive" className="space-y-2">
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist-700" />
          <input
            type="text"
            name="q"
            defaultValue={params.q ?? ""}
            placeholder="Search team, event or league…"
            className="w-full rounded-lg border border-void-700 bg-void-900 py-2 pl-9 pr-3 text-sm text-mist-100 placeholder:text-mist-700"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-mist-700">
            From
            <input
              type="date"
              name="from"
              defaultValue={params.from ?? ""}
              className="rounded-md border border-void-700 bg-void-900 px-2 py-1 text-xs text-mist-100"
            />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-mist-700">
            To
            <input
              type="date"
              name="to"
              defaultValue={params.to ?? ""}
              className="rounded-md border border-void-700 bg-void-900 px-2 py-1 text-xs text-mist-100"
            />
          </label>
          <button type="submit" className="rounded-md bg-ion-500 px-3 py-1.5 text-xs font-medium text-void-950">
            Filter
          </button>
          {(params.q || params.from || params.to) && (
            <Link href="/archive" className="text-xs text-mist-700 hover:text-mist-300">
              Clear
            </Link>
          )}
        </div>
      </form>

      {matches.length === 0 && (
        <EmptyState
          title="No recaps found"
          description={params.q || params.from || params.to ? "Try a different search or date range." : "Check back after the next match wraps up."}
        />
      )}

      {matches.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {matches.map((m) => {
            const label = matchLabel(m);
            const score = m.format === "vs" && m.home_score !== null && m.away_score !== null ? `${m.home_score}–${m.away_score}` : null;
            return (
              <Link key={m.id} href={`/matches/${m.id}/${matchSlug(m)}`}>
                <Card className="h-full overflow-hidden p-0 hover:border-ion-500/40 transition-colors">
                  <div className="relative aspect-video w-full overflow-hidden bg-void-800">
                    {m.thumbnail_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.thumbnail_url} alt={`${m.home_team} vs ${m.away_team} match poster`} className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-void-700 to-void-900">
                        <CheckCircle2 size={22} className="text-mist-700" />
                      </div>
                    )}
                    <div className="absolute left-2 top-2">
                      <Badge tone="default">FULL-TIME</Badge>
                    </div>
                    {score && (
                      <div className="absolute right-2 top-2 rounded-md bg-void-950/80 px-2 py-1 text-xs font-semibold text-mist-100">
                        {score}
                      </div>
                    )}
                  </div>
                  <div className="space-y-1.5 p-4">
                    <p className="text-sm font-medium text-mist-100">{label}</p>
                    <p className="text-xs text-mist-700">
                      {m.competition ? `${m.competition} · ` : ""}
                      {new Date(m.kickoff_at).toLocaleDateString()}
                    </p>
                    {m.recap && <p className="line-clamp-2 text-sm text-mist-300">{m.recap.replace(/[#*_>-]/g, "")}</p>}
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2">
          <Link
            href={pageHref(Math.max(1, page - 1))}
            aria-disabled={page <= 1}
            className={`rounded-md border border-void-700 px-3 py-1.5 text-xs ${page <= 1 ? "pointer-events-none opacity-40" : "text-mist-300 hover:bg-void-800"}`}
          >
            ← Prev
          </Link>
          <span className="text-xs text-mist-700">
            Page {page} of {totalPages}
          </span>
          <Link
            href={pageHref(Math.min(totalPages, page + 1))}
            aria-disabled={page >= totalPages}
            className={`rounded-md border border-void-700 px-3 py-1.5 text-xs ${page >= totalPages ? "pointer-events-none opacity-40" : "text-mist-300 hover:bg-void-800"}`}
          >
            Next →
          </Link>
        </div>
      )}

      <Card className="text-center">
        <p className="text-sm text-mist-300">Want to watch the next one live, with chat?</p>
        <Link href="/signin" className="mt-2 inline-block text-sm font-medium text-ion-500 hover:underline">
          Sign up free with Google →
        </Link>
      </Card>
    </div>
  );
}
