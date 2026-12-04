import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ users: [] });

    const { data, error } = await supabase
      .from("arena_live_users")
      .select(
        "id, username, display_name, email, is_admin, is_muted, plan, plan_expires_at, invite_code, invited_by, invite_max_uses, invite_expires_at, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(500);

    if (error) throw new Error("Could not load users.");

    const rows = (data ?? []) as {
      id: string;
      username: string;
      display_name: string | null;
      email: string | null;
      is_admin: boolean;
      is_muted: boolean;
      plan: string | null;
      plan_expires_at: string | null;
      invite_code: string;
      invited_by: string | null;
      invite_max_uses: number | null;
      invite_expires_at: string | null;
      created_at: string;
    }[];

    // Count invitees per user and resolve inviter usernames locally —
    // cheaper than N extra queries for what's already a small user list.
    const byId = new Map(rows.map((r) => [r.id, r]));
    const invitedCounts = new Map<string, number>();
    for (const r of rows) {
      if (r.invited_by) invitedCounts.set(r.invited_by, (invitedCounts.get(r.invited_by) ?? 0) + 1);
    }

    const users = rows.map((r) => ({
      id: r.id,
      username: r.username,
      displayName: r.display_name,
      email: r.email,
      isAdmin: r.is_admin,
      isMuted: r.is_muted,
      plan: r.plan ?? "free",
      planExpiresAt: r.plan_expires_at,
      inviteCode: r.invite_code,
      invitedByUsername: r.invited_by ? byId.get(r.invited_by)?.username ?? null : null,
      invitedCount: invitedCounts.get(r.id) ?? 0,
      inviteMaxUses: r.invite_max_uses,
      inviteExpiresAt: r.invite_expires_at,
      createdAt: r.created_at,
    }));

    return NextResponse.json({ users });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
