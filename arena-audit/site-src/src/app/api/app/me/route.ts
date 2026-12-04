import { NextRequest, NextResponse } from "next/server";
import { verifySession } from "@/lib/utils/session";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

/**
 * GET /api/app/me — profile for the mobile app (Bearer token).
 * Returns the user's invite code, premium status and ACTIVE referral count.
 * A referral counts as ACTIVE when the invited user has opened the app in
 * the last 7 days (last_app_seen). Also stamps last_app_seen for the caller.
 */

// ACTIVE window: opened the app within the last 7 days.
const ACTIVE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
// Reward: 10 active referrals → 1 month of premium.
const REFERRAL_TARGET = 10;

export async function GET(req: NextRequest) {
  try {
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const auth = req.headers.get("authorization") || "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    const session = token ? await verifySession(token) : null;
    if (!session || session.expiresAt < Date.now()) {
      return NextResponse.json({ error: "Sign-in required." }, { status: 401 });
    }

    const { data: user } = await supabase
      .from("arena_live_users")
      .select("id, username, invite_code, plan, plan_expires_at")
      .eq("id", session.userId)
      .maybeSingle();
    const u = user as { id: string; username: string; invite_code: string; plan: string | null; plan_expires_at: string | null } | null;
    if (!u) return NextResponse.json({ error: "User not found." }, { status: 404 });

    const now = Date.now();
    const planExpires = u.plan_expires_at ? new Date(u.plan_expires_at).getTime() : 0;
    const premium = u.plan === "premium" && planExpires > now;

    // Count ACTIVE referrals (opened the app within the window).
    const { count } = await supabase
      .from("arena_live_users")
      .select("id", { count: "exact", head: true })
      .eq("invited_by", u.id)
      .gte("last_app_seen", new Date(now - ACTIVE_WINDOW_MS).toISOString());

    // Stamp the caller's own last_app_seen.
    await supabase
      .from("arena_live_users")
      .update({ last_app_seen: new Date().toISOString() } as never)
      .eq("id", u.id);

    return NextResponse.json({
      username: u.username,
      invite_code: u.invite_code,
      plan: u.plan ?? "free",
      plan_expires_at: u.plan_expires_at,
      premium,
      active_referrals: count ?? 0,
      referral_target: REFERRAL_TARGET,
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
