import "server-only";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const REFERRAL_REWARD_THRESHOLD = 10;
export const REFERRAL_REWARD_MONTHS = 3;

/**
 * Called after a new user is created with invited_by set. When the inviter
 * reaches the threshold of active invites, grant them REFERRAL_REWARD_MONTHS
 * of premium — extending any existing premium window rather than replacing
 * it. Fire-and-forget safe: a failure never blocks registration.
 */
export async function maybeGrantReferralReward(inviterId: string): Promise<void> {
  try {
    const supabase = getSupabaseServerClient();
    if (!supabase) return;
    const { count } = await supabase
      .from("arena_live_users")
      .select("id", { count: "exact", head: true })
      .eq("invited_by", inviterId);
    if ((count ?? 0) < REFERRAL_REWARD_THRESHOLD) return;

    const { data: inviter } = await supabase
      .from("arena_live_users")
      .select("plan, plan_expires_at")
      .eq("id", inviterId)
      .maybeSingle();
    const row = inviter as { plan: string | null; plan_expires_at: string | null } | null;
    if (!row) return; // inviter row missing or plan columns not migrated yet

    // Grant regardless of current plan: upgrade free → premium and stack 3
    // months on any remaining window.
    const now = Date.now();
    const current = row.plan_expires_at ? new Date(row.plan_expires_at).getTime() : 0;
    const base = Math.max(now, current); // stack on remaining time
    const expires = new Date(base + REFERRAL_REWARD_MONTHS * 30 * 24 * 60 * 60 * 1000).toISOString();
    await supabase
      .from("arena_live_users")
      .update({ plan: "premium", plan_expires_at: expires } as never)
      .eq("id", inviterId);
  } catch (err) {
    console.warn("[referral-reward]", err instanceof Error ? err.message : err);
  }
}
