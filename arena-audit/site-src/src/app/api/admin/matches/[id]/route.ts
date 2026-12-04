import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";
import { pingIndexNow } from "@/lib/utils/indexNowPing";
import { isUrlish } from "@/lib/utils/mediaUrl";

const matchUpdateInput = z.object({
  title: z.string().min(1).optional(),
  format: z.enum(["vs", "event"]).optional(),
  homeTeam: z.string().optional(),
  awayTeam: z.string().optional(),
  competition: z.string().optional(),
  kickoffAt: z.string().min(1).optional(),
  status: z.enum(["upcoming", "live", "ended"]).optional(),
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
  showOnApp: z.boolean().optional(),
  publicEmbed: z.boolean().optional(),
  publicEmbedBackup: z.boolean().optional(),
  publicEmbedBackup2: z.boolean().optional(),
  publicEmbedIran: z.boolean().optional(),
  appOnly: z.boolean().optional(),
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

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const { id } = await params;
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const parsed = matchUpdateInput.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid match data." }, { status: 400 });
    }
    const m = parsed.data;

    const update: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (m.title !== undefined) update.title = m.title;
    if (m.format !== undefined) update.format = m.format;
    if (m.homeTeam !== undefined) update.home_team = m.homeTeam.trim() || null;
    if (m.awayTeam !== undefined) update.away_team = m.awayTeam.trim() || null;
    if (m.competition !== undefined) update.competition = m.competition || null;
    if (m.kickoffAt !== undefined) update.kickoff_at = m.kickoffAt;
    if (m.status !== undefined) update.status = m.status;
    if (m.hdUrl !== undefined) update.hd_url = m.hdUrl || null;
    if (m.sdUrl !== undefined) update.sd_url = m.sdUrl || null;
    if (m.thumbnailUrl !== undefined) update.thumbnail_url = m.thumbnailUrl || null;
    if (m.refererHeader !== undefined) update.referer_header = m.refererHeader || null;
    if (m.userAgent !== undefined) update.user_agent = m.userAgent || null;
    if (m.embedCode !== undefined) update.embed_code = m.embedCode || null;
    if (m.embedCodeBackup !== undefined) update.embed_code_backup = m.embedCodeBackup || null;
    if (m.embedCodeBackup2 !== undefined) update.embed_code_backup2 = m.embedCodeBackup2 || null;
    if (m.embedCodeIran !== undefined) update.embed_code_iran = m.embedCodeIran || null;
    if (m.hdUrlIran !== undefined) update.hd_url_iran = m.hdUrlIran || null;
    if (m.hdUrlIranBackup !== undefined) update.hd_url_iran_backup = m.hdUrlIranBackup || null;
    if (m.hdUrlIranBackup2 !== undefined) update.hd_url_iran_backup2 = m.hdUrlIranBackup2 || null;
    if (m.appM3u8Main !== undefined) update.app_m3u8_main = m.appM3u8Main || null;
    if (m.appDescription !== undefined) update.app_description = m.appDescription || null;
    if (m.showOnApp !== undefined) update.show_on_app = m.showOnApp;
    if (m.publicEmbed !== undefined) update.public_embed = m.publicEmbed;
  if (m.publicEmbedBackup !== undefined) update.public_embed_backup = m.publicEmbedBackup;
  if (m.publicEmbedBackup2 !== undefined) update.public_embed_backup2 = m.publicEmbedBackup2;
  if (m.publicEmbedIran !== undefined) update.public_embed_iran = m.publicEmbedIran;
    if (m.appOnly !== undefined) update.app_only = m.appOnly;
    if (m.appM3u8Persian !== undefined) update.app_m3u8_persian = m.appM3u8Persian || null;
    if (m.appReferer !== undefined) update.app_referer = m.appReferer || null;
    if (m.appOrigin !== undefined) update.app_origin = m.appOrigin || null;
    if (m.appRefererPersian !== undefined) update.app_referer_persian = m.appRefererPersian || null;
    if (m.appOriginPersian !== undefined) update.app_origin_persian = m.appOriginPersian || null;
    if (m.appUserAgentPersian !== undefined) update.app_user_agent_persian = m.appUserAgentPersian || null;
    if (m.appUserAgent !== undefined) update.app_user_agent = m.appUserAgent || null;
    if (m.homeScore !== undefined) update.home_score = m.homeScore;
    if (m.awayScore !== undefined) update.away_score = m.awayScore;
    if (m.recap !== undefined) update.recap = m.recap || null;
    if (m.recapVideoUrl !== undefined) update.recap_video_url = m.recapVideoUrl || null;
    if (m.appVideoUrl !== undefined) update.app_video_url = m.appVideoUrl || null;
    if (m.metaDescription !== undefined) update.meta_description = m.metaDescription || null;
    if (m.venueName !== undefined) update.venue_name = m.venueName || null;
    if (m.venueLocality !== undefined) update.venue_locality = m.venueLocality || null;
    if (m.venueCountry !== undefined) update.venue_country = m.venueCountry || null;
    if (m.fotmobId !== undefined) update.fotmob_id = m.fotmobId;

    const { data, error } = await supabase
      .from("arena_live_matches")
      .update(update as never)
      .eq("id", id)
      .select()
      .single();

    if (error) throw new Error("Could not update match.");
    // Any successful edit → ping IndexNow so Bing recrawls immediately
    // (IndexNow dedupes repeats; pinging on every save is safe and gives the
    // admin a reliable "I saved → it was submitted" guarantee).
    const r = data as { id: string; title: string; format?: string; home_team?: string | null; away_team?: string | null; kickoff_at?: string | null };
    await pingIndexNow([{ id: r.id, title: r.title, format: r.format, home_team: r.home_team, away_team: r.away_team, kickoff_at: r.kickoff_at }]);
    return NextResponse.json({ match: data });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const { id } = await params;
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const { error } = await supabase.from("arena_live_matches").delete().eq("id", id);
    if (error) throw new Error("Could not delete match.");

    return NextResponse.json({ ok: true });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
