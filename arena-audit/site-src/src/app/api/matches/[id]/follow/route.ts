import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireUser(req);
    if (auth.error) return auth.error;

    const { id } = await params;
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const { error } = await supabase
      .from("arena_live_match_follows")
      .upsert({ user_id: auth.session.userId, match_id: id } as never);

    if (error) throw new Error("Could not follow match.");
    return NextResponse.json({ following: true });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireUser(req);
    if (auth.error) return auth.error;

    const { id } = await params;
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const { error } = await supabase
      .from("arena_live_match_follows")
      .delete()
      .eq("user_id", auth.session.userId)
      .eq("match_id", id);

    if (error) throw new Error("Could not unfollow match.");
    return NextResponse.json({ following: false });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
