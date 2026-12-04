import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";
import { verifySession } from "@/lib/utils/session";
import { effectiveMatchStatus } from "@/lib/utils/matchStatus";
import { matchSlug } from "@/lib/utils/slug";

/**
 * Mobile-app feed (v1, Android).
 *
 * GET /api/app/feed
 *   → { updated_at, matches: [...], channels: [...] }
 *
 * One lightweight JSON call the Android app makes on launch / pull-to-refresh.
 * Auth: optional APP_API_KEY header (set APP_API_KEY env on the server; when
 * unset the endpoint is open — matches the public site behaviour for
 * upcoming/live data. Stream URLs are NOT included here; the app resolves
 * them per-match via /api/app/match/<id> so links never leak early.
 *
 * The admin dashboard remains the single source of truth: whatever
 * autocreate/autostream/admin writes to arena_live_matches shows up here.
 */

// Cache edge-side for 60s — the app polls this on open; cheap for the origin.
export const revalidate = 60;

interface MatchRow {
  id: string;
  title: string;
  format: "vs" | "event";
  home_team: string | null;
  away_team: string | null;
  competition: string | null;
  kickoff_at: string;
  status: string;
  thumbnail_url: string | null;
  app_description: string | null;
  meta_description: string | null;
  recap: string | null;
  recap_video_url: string | null;
  app_video_url: string | null;
}

/**
 * Image URL for the app: external hosts (Telegram storage worker, referer-
 * locked CDNs) are routed through /api/app/img so mobile clients can load
 * them; site-internal paths (/api/image/..., /icons/...) pass through as-is
 * — proxying our own origin dead-loops and 502s.
 */
function appImageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) {
    try {
      const host = new URL(url).hostname;
      if (host === "arenalive.ir" || host === "www.arenalive.ir") return url;
    } catch {
      return null;
    }
    return `/api/app/img?u=${encodeURIComponent(url)}`;
  }
  // Site-relative path (e.g. /api/image/<fileId>) — usable directly.
  return url;
}

export async function GET(req: NextRequest) {
  try {
    const expected = process.env.APP_API_KEY || "";
    if (expected) {
      const given = req.headers.get("x-app-key") || "";
      if (given !== expected) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "unavailable" }, { status: 503 });

    const now = Date.now();
    const since = new Date(now - 3 * 3600 * 1000).toISOString(); // include live matches that started ≤3h ago
    const until = new Date(now + 36 * 3600 * 1000).toISOString(); // today + tomorrow window
    // Archive mode (?archive=1): return ended matches from the last 7 days
    // (with recap text + recap video) instead of upcoming/live ones. Keeps
    // the single feed endpoint; the app calls it once more for the Archive tab.
    const archive = req.nextUrl.searchParams.get("archive") === "1";
    const archiveSince = new Date(now - 7 * 24 * 3600 * 1000).toISOString();

    // Premium gate: 18+ (adult) channels are visible only to users with an
    // active premium plan (referral reward or $2 crypto payment).
    let premium = false;
    const authHeader = req.headers.get("authorization") || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (bearer) {
      try {
        const session = await verifySession(bearer);
        if (session && session.expiresAt > Date.now()) {
          const { data: u } = await supabase
            .from("arena_live_users")
            .select("plan, plan_expires_at")
            .eq("id", session.userId)
            .maybeSingle();
          const row = u as { plan: string | null; plan_expires_at: string | null } | null;
          premium = row?.plan === "premium" && (!row?.plan_expires_at || new Date(row.plan_expires_at).getTime() > Date.now());
        }
      } catch {
        // Bad token → treat as anonymous (adult hidden).
      }
    }

    // Archive requests only need matches — skip channel/banner queries (CPU-friendlier).
    if (archive) {
      const matchesRes = await supabase
        .from("arena_live_matches")
        .select("id, title, format, home_team, away_team, competition, kickoff_at, status, thumbnail_url, app_description, meta_description, recap, recap_video_url, app_video_url, show_on_app, app_only")
        .gte("kickoff_at", archiveSince)
        .eq("status", "ended")
        .eq("show_on_app", true)
        .order("kickoff_at", { ascending: false })
        .limit(60);
      if (matchesRes.error) throw new Error("matches query failed");
      const matches = ((matchesRes.data ?? []) as MatchRow[]).map((m) => ({
        id: m.id,
        slug: matchSlug({ format: m.format, title: m.title, home_team: m.home_team, away_team: m.away_team, kickoff_at: m.kickoff_at }),
        title: m.title,
        competition: m.competition,
        description: m.app_description || m.meta_description || null,
        recap: m.recap || null,
        recap_video_url: m.app_video_url || (m as unknown as { recap_video_url?: string | null }).recap_video_url || null,
        kickoff_at: m.kickoff_at,
        status: "ended",
        thumbnail: appImageUrl(m.thumbnail_url),
        web_url: `https://arenalive.ir/matches/${m.id}/${matchSlug({ format: m.format, title: m.title, home_team: m.home_team, away_team: m.away_team, kickoff_at: m.kickoff_at })}`,
      }));
      return NextResponse.json({ updated_at: new Date().toISOString(), matches, archive: true }, { headers: { "Cache-Control": "public, max-age=300" } });
    }

    const [matchesRes, channelsRes, bannersRes] = await Promise.all([
      supabase
        .from("arena_live_matches")
        .select("id, title, format, home_team, away_team, competition, kickoff_at, status, thumbnail_url, app_description, meta_description, recap, recap_video_url, app_video_url, show_on_app")
        .gte("kickoff_at", archive ? archiveSince : since)
        .lte("kickoff_at", until)
        [archive ? "eq" : "neq"]("status", "ended")
        .eq("show_on_app", true)
        .order("kickoff_at", { ascending: true })
        .limit(100),
      supabase
        .from("arena_live_channels")
        .select("id, name, category, logo_url, hls_url, app_description, show_on_app, app_only, app_referer, app_origin, app_user_agent")
        .eq("is_active", true)
        .order("category", { ascending: true })
        .order("sort_order", { ascending: true })
        .limit(200),
      supabase
        .from("arena_live_app_banners")
        .select("id, title, subtitle, image_url, link_url")
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .limit(10),
    ]);

    if (matchesRes.error) throw new Error("matches query failed");
    const banners = (bannersRes.error ? [] : (bannersRes.data ?? [])) as {
      id: string; title: string; subtitle: string | null;
      image_url: string; link_url: string | null;
    }[];
    const channelsRaw = (channelsRes.error ? [] : (channelsRes.data ?? [])) as {
      id: string;
      name: string;
      category: string;
      logo_url: string | null;
      hls_url: string | null;
      app_description: string | null;
      show_on_app: boolean;
      app_referer?: string | null;
      app_origin?: string | null;
      app_user_agent?: string | null;
    }[];
    let channels = premium
        ? channelsRaw
        : channelsRaw.filter((c) => c.category !== "adult");
    channels = channels.filter((c) => c.show_on_app !== false);

    const matches = ((matchesRes.data ?? []) as MatchRow[]).map((m) => ({
      id: m.id,
      slug: matchSlug({
        format: m.format,
        title: m.title,
        home_team: m.home_team,
        away_team: m.away_team,
        kickoff_at: m.kickoff_at,
      }),
      title: m.title,
      competition: m.competition,
      description: m.app_description || m.meta_description || null,
      recap: m.recap || null,
      recap_video_url: m.app_video_url || (m as unknown as { recap_video_url?: string | null }).recap_video_url || null,
      kickoff_at: m.kickoff_at,
      status: effectiveMatchStatus(m.status as "upcoming" | "live" | "ended", m.kickoff_at),
      // Images for the app: external hosts (Telegram worker, referer-locked
      // CDNs) go through /api/app/img; site-internal paths (/api/image/...)
      // are passed through untouched — self-proxying them via /api/app/img
      // dead-loops and 502s. The app absolutizes relative paths against the
      // API base URL.
      thumbnail: appImageUrl(m.thumbnail_url),
      // Deep link the app can also open in a browser as a fallback.
      web_url: `https://arenalive.ir/matches/${m.id}/${matchSlug({
        format: m.format,
        title: m.title,
        home_team: m.home_team,
        away_team: m.away_team,
        kickoff_at: m.kickoff_at,
      })}`,
    }));

    return NextResponse.json(
      {
        updated_at: new Date().toISOString(),
        matches,
        channels: channels.map((c) => ({
          id: c.id,
          name: c.name,
          category: c.category,
          logo: appImageUrl(c.logo_url),
          hls: c.hls_url ?? null,
          description: c.app_description ?? null,
          headers: {
            referer: c.app_referer ?? null,
            origin: c.app_origin ?? null,
            user_agent: c.app_user_agent ?? null,
          },
        })),
        banners: banners.map((b) => ({
          id: b.id,
          title: b.title,
          subtitle: b.subtitle,
          image: appImageUrl(b.image_url),
          link: b.link_url,
        })),
      },
      { headers: { "Cache-Control": "public, max-age=60" } },
    );
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
