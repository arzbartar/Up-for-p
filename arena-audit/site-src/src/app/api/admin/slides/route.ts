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
    if (!supabase) return NextResponse.json({ slides: [] });

    const { data, error } = await supabase
      .from("arena_live_slides")
      .select("*")
      .order("sort_order", { ascending: true });

    if (error) throw new Error("Could not load slides.");
    return NextResponse.json({ slides: data ?? [] });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

const slideInput = z.object({
  imageUrl: z.string().refine(isUrlish),
  linkUrl: z.string().refine(isUrlish).optional().or(z.literal("")),
  section: z.enum(["matches", "channels"]).default("matches"),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const parsed = slideInput.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "A valid image URL is required." }, { status: 400 });
    }

    // New slides go to the end of the order.
    const { data: existing } = await supabase
      .from("arena_live_slides")
      .select("sort_order")
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    const nextOrder = ((existing as { sort_order: number } | null)?.sort_order ?? -1) + 1;

    const { data, error } = await supabase
      .from("arena_live_slides")
      .insert({
        image_url: parsed.data.imageUrl,
        link_url: parsed.data.linkUrl || null,
        section: parsed.data.section,
        sort_order: nextOrder,
      } as never)
      .select()
      .single();

    if (error) throw new Error("Could not create slide.");
    return NextResponse.json({ slide: data });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
