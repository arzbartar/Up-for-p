import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

export async function GET(req: NextRequest) {
  try {
    const session = await getSession(req);
    if (!session) return NextResponse.json({ user: null });

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ user: null });

    const { data } = await supabase
      .from("arena_live_users")
      .select("username, display_name, invite_code, is_admin, created_at, invite_max_uses, invite_expires_at, plan")
      .eq("id", session.userId)
      .maybeSingle();

    if (!data) return NextResponse.json({ user: null });

    const user = data as {
      username: string;
      display_name: string | null;
      invite_code: string;
      is_admin: boolean;
      created_at: string;
      invite_max_uses: number | null;
      invite_expires_at: string | null;
      plan: string | null;
    };

    const { count: invitedCount } = await supabase
      .from("arena_live_users")
      .select("id", { count: "exact", head: true })
      .eq("invited_by", session.userId);

    return NextResponse.json({
      user: {
        id: session.userId,
        username: user.username,
        displayName: user.display_name,
        inviteCode: user.invite_code,
        isAdmin: user.is_admin,
        createdAt: user.created_at,
        invitedCount: invitedCount ?? 0,
        inviteMaxUses: user.invite_max_uses,
        plan: user.plan,
        inviteExpiresAt: user.invite_expires_at,
      },
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
