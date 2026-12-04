import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isUrlish } from "@/lib/utils/mediaUrl";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

const channelUpdate = z.object({
  name: z.string().min(1).optional(),
  category: z.enum(["movies", "series", "music", "news", "sport", "kids", "documentary", "entertainment", "adult", "other"]).optional(),
  logoUrl: z.string().refine(isUrlish).optional().or(z.literal("")),
  hlsUrl: z.string().optional(),
  hlsUrlBackup: z.string().optional(),
  hlsUrlBackup2: z.string().optional(),
  embedCode: z.string().optional(),
  embedCodeBackup: z.string().optional(),
  embedCodeBackup2: z.string().optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
  appDescription: z.string().max(5000).optional(),
  showOnSite: z.boolean().optional(),
  showOnApp: z.boolean().optional(),
  appOnly: z.boolean().optional(),
  appReferer: z.string().max(2000).optional(),
  appOrigin: z.string().max(2000).optional(),
  appUserAgent: z.string().max(500).optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const { id } = await params;
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const parsed = channelUpdate.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid channel data." }, { status: 400 });
    }
    const c = parsed.data;

    const update: Record<string, unknown> = {};
    if (c.name !== undefined) update.name = c.name;
    if (c.category !== undefined) update.category = c.category;
    if (c.logoUrl !== undefined) update.logo_url = c.logoUrl || null;
    if (c.hlsUrl !== undefined) update.hls_url = c.hlsUrl || null;
    if (c.hlsUrlBackup !== undefined) update.hls_url_backup = c.hlsUrlBackup || null;
    if (c.hlsUrlBackup2 !== undefined) update.hls_url_backup2 = c.hlsUrlBackup2 || null;
    if (c.embedCode !== undefined) update.embed_code = c.embedCode || null;
    if (c.embedCodeBackup !== undefined) update.embed_code_backup = c.embedCodeBackup || null;
    if (c.embedCodeBackup2 !== undefined) update.embed_code_backup2 = c.embedCodeBackup2 || null;
    if (c.sortOrder !== undefined) update.sort_order = c.sortOrder;
    if (c.isActive !== undefined) update.is_active = c.isActive;
    if (c.appDescription !== undefined) update.app_description = c.appDescription || null;
    if (c.showOnSite !== undefined) update.show_on_site = c.showOnSite;
    if (c.showOnApp !== undefined) update.show_on_app = c.showOnApp;
    if (c.appOnly !== undefined) update.app_only = c.appOnly;
    if (c.appReferer !== undefined) update.app_referer = c.appReferer || null;
    if (c.appOrigin !== undefined) update.app_origin = c.appOrigin || null;
    if (c.appUserAgent !== undefined) update.app_user_agent = c.appUserAgent || null;

    const { data, error } = await supabase
      .from("arena_live_channels")
      .update(update as never)
      .eq("id", id)
      .select()
      .single();

    if (error) throw new Error("Could not update channel.");
    return NextResponse.json({ channel: data });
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

    const { error } = await supabase.from("arena_live_channels").delete().eq("id", id);
    if (error) throw new Error("Could not delete channel.");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
