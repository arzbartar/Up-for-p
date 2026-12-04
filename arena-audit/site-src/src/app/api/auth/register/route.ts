import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { hashPassword, generateInviteCode, getSeedInviteCode } from "@/lib/utils/auth";
import { maybeGrantReferralReward } from "@/lib/utils/referralReward";
import { attachSession } from "@/lib/utils/apiAuth";
import { rateLimit, clientIp, tooManyRequests } from "@/lib/utils/rateLimit";
import { toSafeErrorResponse } from "@/lib/utils/errors";

const registerInput = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters.")
    .max(20, "Username must be 20 characters or fewer.")
    .regex(/^[a-zA-Z0-9_-]+$/, "Username can only use letters, numbers, - and _."),
  password: z.string().min(8, "Password must be at least 8 characters.").max(200),
  inviteCode: z.string().trim().min(1, "An invite code is required."),
});

export async function POST(req: NextRequest) {
  try {
    // Stops invite-code guessing and mass account creation: 5 / hour / IP.
    const rl = await rateLimit(`register:ip:${clientIp(req)}`, 5, 60 * 60);
    if (!rl.allowed) return tooManyRequests(rl.retryAfter, "Too many sign-up attempts. Please try again later.");
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const parsed = registerInput.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid details." }, { status: 400 });
    }
    const { username, password, inviteCode } = parsed.data;

    // Resolve the invite code: either the bootstrap seed code, or an
    // existing user's personal code. Registration is impossible without
    // one of these — there is no open sign-up path.
    let invitedBy: string | null = null;
    const seed = getSeedInviteCode();
    const usedSeed = seed !== null && inviteCode.toLowerCase() === seed.toLowerCase();

    if (!usedSeed) {
      const { data: inviter } = await supabase
        .from("arena_live_users")
        .select("id, invite_max_uses, invite_expires_at")
        .ilike("invite_code", inviteCode)
        .maybeSingle();

      const row = inviter as { id: string; invite_max_uses: number | null; invite_expires_at: string | null } | null;
      if (!row) return NextResponse.json({ error: "That invite code isn't valid." }, { status: 400 });

      if (row.invite_expires_at && new Date(row.invite_expires_at).getTime() <= Date.now()) {
        return NextResponse.json({ error: "That invite code has expired." }, { status: 400 });
      }
      if (row.invite_max_uses !== null) {
        const { count } = await supabase
          .from("arena_live_users")
          .select("id", { count: "exact", head: true })
          .eq("invited_by", row.id);
        if ((count ?? 0) >= row.invite_max_uses) {
          return NextResponse.json({ error: "That invite code has reached its use limit." }, { status: 400 });
        }
      }

      invitedBy = row.id;
    }

    const { data: taken } = await supabase
      .from("arena_live_users")
      .select("id")
      .ilike("username", username)
      .maybeSingle();
    if (taken) return NextResponse.json({ error: "That username is already taken." }, { status: 409 });

    const passwordHash = await hashPassword(password);

    // Retry on the (very unlikely) chance of an invite-code collision,
    // since the unique index is the real source of truth.
    let created: { id: string; username: string; is_admin: boolean; invite_code: string } | null = null;
    for (let attempt = 0; attempt < 5 && !created; attempt++) {
      const { data, error } = await supabase
        .from("arena_live_users")
        .insert({
          username,
          password_hash: passwordHash,
          display_name: username,
          invite_code: generateInviteCode(),
          invited_by: invitedBy,
        } as never)
        .select("id, username, is_admin, invite_code")
        .single();

      if (!error && data) {
        created = data as typeof created;
        break;
      }
      // 23505 = unique violation. If it's the username, stop; otherwise
      // it's the invite code and we can just try a different one.
      if (error && (error as { code?: string }).code !== "23505") {
        throw new Error("Could not create your account.");
      }
    }

    if (!created) throw new Error("Could not create your account. Please try again.");
    const newUser = created as { id: string; username: string; is_admin: boolean; invite_code: string };

    if (invitedBy) void maybeGrantReferralReward(invitedBy);

    const res = NextResponse.json({
      username: newUser.username,
      inviteCode: newUser.invite_code,
      isAdmin: newUser.is_admin,
    });
    return attachSession(res, newUser);
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
