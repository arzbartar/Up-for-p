import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

/**
 * Admin CRUD for the mobile app's promo banners.
 * GET    /api/admin/app-banners           → list
 * POST   { title, subtitle?, imageUrl, linkUrl?, sortOrder? }
 * PATCH  { id, ...fields, isActive? }
 * DELETE ?id=
 */
function isUrlish(v: string) {
  return /^https?:\/\//i.test(v) || v.startsWith("/");
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });
    const { data } = await supabase
      .from("arena_live_app_banners")
      .select("*")
      .order("sort_order", { ascending: true });
    return NextResponse.json({ banners: data ?? [] });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const b = (await req.json().catch(() => null)) as {
      title?: string; subtitle?: string; imageUrl?: string; linkUrl?: string; sortOrder?: number;
    } | null;
    if (!b?.title || !b.imageUrl || !isUrlish(b.imageUrl)) {
      return NextResponse.json({ error: "Title and image URL are required." }, { status: 400 });
    }
    const { data, error } = await supabase
      .from("arena_live_app_banners")
      .insert({
        title: b.title,
        subtitle: b.subtitle || null,
        image_url: b.imageUrl,
        link_url: b.linkUrl || null,
        sort_order: b.sortOrder ?? 0,
      } as never)
      .select()
      .single();
    if (error) throw new Error("Could not create banner.");
    return NextResponse.json({ banner: data });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const b = (await req.json().catch(() => null)) as {
      id?: string; title?: string; subtitle?: string; imageUrl?: string;
      linkUrl?: string; sortOrder?: number; isActive?: boolean;
    } | null;
    if (!b?.id) return NextResponse.json({ error: "id required." }, { status: 400 });

    const update: Record<string, unknown> = {};
    if (b.title !== undefined) update.title = b.title;
    if (b.subtitle !== undefined) update.subtitle = b.subtitle || null;
    if (b.imageUrl !== undefined && isUrlish(b.imageUrl)) update.image_url = b.imageUrl;
    if (b.linkUrl !== undefined) update.link_url = b.linkUrl || null;
    if (b.sortOrder !== undefined) update.sort_order = b.sortOrder;
    if (b.isActive !== undefined) update.is_active = b.isActive;

    const { error } = await supabase
      .from("arena_live_app_banners")
      .update(update as never)
      .eq("id", b.id);
    if (error) throw new Error("Could not update banner.");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });
    const id = req.nextUrl.searchParams.get("id") || "";
    if (!id) return NextResponse.json({ error: "id required." }, { status: 400 });
    const { error } = await supabase.from("arena_live_app_banners").delete().eq("id", id);
    if (error) throw new Error("Could not delete banner.");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
