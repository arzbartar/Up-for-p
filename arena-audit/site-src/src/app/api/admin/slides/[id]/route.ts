import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isUrlish } from "@/lib/utils/mediaUrl";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

const slideUpdate = z.object({
  imageUrl: z.string().refine(isUrlish).optional(),
  linkUrl: z.string().refine(isUrlish).optional().or(z.literal("")),
  sortOrder: z.number().int().optional(),
  isActive: z.boolean().optional(),
  section: z.enum(["matches", "channels"]).optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const { id } = await params;
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const parsed = slideUpdate.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid slide data." }, { status: 400 });
    }
    const s = parsed.data;

    const update: Record<string, unknown> = {};
    if (s.imageUrl !== undefined) update.image_url = s.imageUrl;
    if (s.linkUrl !== undefined) update.link_url = s.linkUrl || null;
    if (s.sortOrder !== undefined) update.sort_order = s.sortOrder;
    if (s.isActive !== undefined) update.is_active = s.isActive;
    if (s.section !== undefined) update.section = s.section;

    const { data, error } = await supabase
      .from("arena_live_slides")
      .update(update as never)
      .eq("id", id)
      .select()
      .single();

    if (error) throw new Error("Could not update slide.");
    return NextResponse.json({ slide: data });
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

    const { error } = await supabase.from("arena_live_slides").delete().eq("id", id);
    if (error) throw new Error("Could not delete slide.");
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
