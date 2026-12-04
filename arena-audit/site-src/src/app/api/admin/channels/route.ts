import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isUrlish } from "@/lib/utils/mediaUrl";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ channels: [] });

    const { data, error } = await supabase
      .from("arena_live_channels")
      .select("*")
      .order("category", { ascending: true })
      .order("sort_order", { ascending: true });

    if (error) throw new Error("Could not load channels.");
    return NextResponse.json({ channels: data ?? [] });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

const channelInput = z.object({
  name: z.string().min(1),
  category: z.enum(["movies", "series", "music", "news", "sport", "kids", "documentary", "entertainment", "adult", "other"]).default("other"),
  logoUrl: z.string().refine(isUrlish).optional().or(z.literal("")),
  hlsUrl: z.string().optional(),
  hlsUrlBackup: z.string().optional(),
  hlsUrlBackup2: z.string().optional(),
  embedCode: z.string().optional(),
  embedCodeBackup: z.string().optional(),
  embedCodeBackup2: z.string().optional(),
  appDescription: z.string().max(5000).optional(),
  showOnSite: z.boolean().optional(),
  showOnApp: z.boolean().optional(),
  appOnly: z.boolean().optional(),
  appReferer: z.string().max(2000).optional(),
  appOrigin: z.string().max(2000).optional(),
  appUserAgent: z.string().max(500).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const parsed = channelInput.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid channel data." }, { status: 400 });
    }
    const c = parsed.data;

    // New channels go to the end of their category's order.
    const { data: existing } = await supabase
      .from("arena_live_channels")
      .select("sort_order")
      .eq("category", c.category)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    const nextOrder = ((existing as { sort_order: number } | null)?.sort_order ?? -1) + 1;

    const { data, error } = await supabase
      .from("arena_live_channels")
      .insert({
        name: c.name,
        category: c.category,
        logo_url: c.logoUrl || null,
        hls_url: c.hlsUrl || null,
        hls_url_backup: c.hlsUrlBackup || null,
        hls_url_backup2: c.hlsUrlBackup2 || null,
        embed_code: c.embedCode || null,
        embed_code_backup: c.embedCodeBackup || null,
        embed_code_backup2: c.embedCodeBackup2 || null,
        app_description: c.appDescription || null,
        show_on_site: c.showOnSite ?? true,
        show_on_app: c.showOnApp ?? true,
        app_only: c.appOnly === true,
        app_referer: c.appReferer || null,
        app_origin: c.appOrigin || null,
        app_user_agent: c.appUserAgent || null,
        sort_order: nextOrder,
      } as never)
      .select()
      .single();

    if (error) throw new Error("Could not create channel.");
    return NextResponse.json({ channel: data });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
