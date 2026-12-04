import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

/**
 * Admin CRUD for the /app download page links.
 * GET  → list   POST { label, url, notes?, sortOrder? }
 * PATCH { id, ...fields, isActive? }   DELETE ?id=
 */

const upsertSchema = z.object({
  label: z.string().min(1).max(120),
  url: z.string().min(1).max(600),
  notes: z.string().max(300).optional(),
  sortOrder: z.number().int().optional(),
});

const patchSchema = z.object({
  id: z.string().uuid(),
  label: z.string().min(1).max(120).optional(),
  url: z.string().min(1).max(600).optional(),
  notes: z.string().max(300).optional(),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });
    const { data } = await supabase
      .from("arena_live_download_links")
      .select("*")
      .order("sort_order", { ascending: true });
    return NextResponse.json({ links: data ?? [] });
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
    const parsed = upsertSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Label and URL are required." }, { status: 400 });
    const { data, error } = await supabase
      .from("arena_live_download_links")
      .insert({
        label: parsed.data.label,
        url: parsed.data.url,
        notes: parsed.data.notes || null,
        sort_order: parsed.data.sortOrder ?? 0,
      } as never)
      .select()
      .single();
    if (error) throw new Error("Could not create link.");
    return NextResponse.json({ link: data });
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
    const parsed = patchSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Invalid data." }, { status: 400 });
    const { id, ...rest } = parsed.data;
    const update: Record<string, unknown> = {};
    if (rest.label !== undefined) update.label = rest.label;
    if (rest.url !== undefined) update.url = rest.url;
    if (rest.notes !== undefined) update.notes = rest.notes || null;
    if (rest.sortOrder !== undefined) update.sort_order = rest.sortOrder;
    if (rest.isActive !== undefined) update.is_active = rest.isActive;
    const { error } = await supabase
      .from("arena_live_download_links")
      .update(update as never)
      .eq("id", id);
    if (error) throw new Error("Could not update link.");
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
    const { error } = await supabase.from("arena_live_download_links").delete().eq("id", id);
    if (error) throw new Error("Could not delete link.");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
