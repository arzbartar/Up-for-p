import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";
import { pingIndexNow } from "@/lib/utils/indexNowPing";
import { isUrlish } from "@/lib/utils/mediaUrl";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ matches: [] });

    // Archive support: ?status=ended pulls a deep, paginated ended-only
    // list (default 100-cap left untouched for the plain admin feed, which
    // must stay fast). Month filter via before/after ISO bounds.
    const status = req.nextUrl.searchParams.get("status");
    const before = req.nextUrl.searchParams.get("before");
    const after = req.nextUrl.searchParams.get("after");
    const limit = Math.min(Number(req.nextUrl.searchParams.get("limit")) || 100, 500);
    const offset = Math.max(Number(req.nextUrl.searchParams.get("offset")) || 0, 0);

    // No cap for live/upcoming (admin must see every match); ended stays
    // paginated for speed.
    let query = supabase
      .from("arena_live_matches")
      .select("*")
      .order("kickoff_at", { ascending: false });
    if (status === "ended") {
      query = query.range(offset, offset + limit - 1);
    }
    if (status) query = query.eq("status", status);
    if (before) query = query.lt("kickoff_at", before);
    if (after) query = query.gte("kickoff_at", after);
    const { data, error } = await query;

    if (error) throw new Error("Could not load matches.");
    return NextResponse.json({ matches: data ?? [] });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

const matchInput = z.object({
  title: z.string().min(1),
  format: z.enum(["vs", "event"]).default("vs"),
  homeTeam: z.string().optional(),
  awayTeam: z.string().optional(),
  competition: z.string().optional(),
  kickoffAt: z.string().min(1),
  status: z.enum(["upcoming", "live", "ended"]),
  showOnApp: z.boolean().optional(),
  publicEmbed: z.boolean().optional(),
  publicEmbedBackup: z.boolean().optional(),
  publicEmbedBackup2: z.boolean().optional(),
  publicEmbedIran: z.boolean().optional(),
  appOnly: z.boolean().optional(),
  hdUrl: z.string().refine(isUrlish).optional().or(z.literal("")),
  sdUrl: z.string().refine(isUrlish).optional().or(z.literal("")),
  thumbnailUrl: z.string().refine(isUrlish).optional().or(z.literal("")),
  refererHeader: z.string().optional(),
  userAgent: z.string().optional(),
  embedCode: z.string().optional(),
  embedCodeBackup: z.string().optional(),
  embedCodeBackup2: z.string().optional(),
  embedCodeIran: z.string().optional(),
  hdUrlIran: z.string().refine(isUrlish).optional().or(z.literal("")),
  hdUrlIranBackup: z.string().refine(isUrlish).optional().or(z.literal("")),
  hdUrlIranBackup2: z.string().refine(isUrlish).optional().or(z.literal("")),
  appM3u8Main: z.string().refine(isUrlish).optional().or(z.literal("")),
  appDescription: z.string().max(5000).optional(),
  appM3u8Persian: z.string().refine(isUrlish).optional().or(z.literal("")),
  appReferer: z.string().optional(),
  appOrigin: z.string().optional(),
  appRefererPersian: z.string().optional(),
  appOriginPersian: z.string().optional(),
  appUserAgentPersian: z.string().optional(),
  appUserAgent: z.string().optional(),
  homeScore: z.number().int().min(0).nullable().optional(),
  awayScore: z.number().int().min(0).nullable().optional(),
  recap: z.string().optional(),
  recapVideoUrl: z.string().optional(),
  appVideoUrl: z.string().optional(),
  metaDescription: z.string().optional(),
  venueName: z.string().optional(),
  venueLocality: z.string().optional(),
  venueCountry: z.string().optional(),
  fotmobId: z.number().int().positive().nullable().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const parsed = matchInput.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid match data." }, { status: 400 });
    }
    const m = parsed.data;
    if (m.format === "vs" && (!m.homeTeam?.trim() || !m.awayTeam?.trim())) {
      return NextResponse.json({ error: "Home and away team are required for a VS match." }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("arena_live_matches")
      .insert({
        title: m.title,
        format: m.format,
        home_team: m.homeTeam?.trim() || null,
        away_team: m.awayTeam?.trim() || null,
        competition: m.competition || null,
        kickoff_at: m.kickoffAt,
        status: m.status,
        hd_url: m.hdUrl || null,
        sd_url: m.sdUrl || null,
        thumbnail_url: m.thumbnailUrl || null,
        referer_header: m.refererHeader || null,
        user_agent: m.userAgent || null,
        embed_code: m.embedCode || null,
        embed_code_backup: m.embedCodeBackup || null,
        embed_code_backup2: m.embedCodeBackup2 || null,
        embed_code_iran: m.embedCodeIran || null,
        hd_url_iran: m.hdUrlIran || null,
        hd_url_iran_backup: m.hdUrlIranBackup || null,
        hd_url_iran_backup2: m.hdUrlIranBackup2 || null,
        app_m3u8_main: m.appM3u8Main || null,
        app_description: m.appDescription || null,
        app_m3u8_persian: m.appM3u8Persian || null,
        app_referer: m.appReferer || null,
        app_origin: m.appOrigin || null,
        app_referer_persian: m.appRefererPersian || null,
        app_origin_persian: m.appOriginPersian || null,
        app_user_agent_persian: m.appUserAgentPersian || null,
        app_user_agent: m.appUserAgent || null,
        home_score: m.homeScore ?? null,
        away_score: m.awayScore ?? null,
        recap: m.recap || null,
        recap_video_url: m.recapVideoUrl || null,
        app_video_url: m.appVideoUrl || null,
        app_only: m.appOnly === true,
        // Default OFF: matches are website-only until the admin explicitly
        // opts them into the app feed (tick "Show this match in the app").
        show_on_app: m.showOnApp === true,
        public_embed: m.publicEmbed === true,
        public_embed_backup: m.publicEmbedBackup === true,
        public_embed_backup2: m.publicEmbedBackup2 === true,
        public_embed_iran: m.publicEmbedIran === true,
        meta_description: m.metaDescription || null,
        venue_name: m.venueName || null,
        venue_locality: m.venueLocality || null,
        venue_country: m.venueCountry || null,
        fotmob_id: m.fotmobId ?? null,
      } as never)
      .select()
      .single();

    if (error) throw new Error("Could not create match.");
    // Manual (e.g. Arabic league) matches never pass through autocreate —
    // ping IndexNow here so admin-created pages get instant-indexed too.
    await pingIndexNow([
      {
        id: (data as { id: string }).id,
        title: (data as { title: string }).title,
        format: (data as { format?: string }).format ?? "vs",
        home_team: (data as { home_team?: string | null }).home_team ?? null,
        away_team: (data as { away_team?: string | null }).away_team ?? null,
        kickoff_at: (data as { kickoff_at?: string | null }).kickoff_at ?? null,
      },
    ]);
    return NextResponse.json({ match: data });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
