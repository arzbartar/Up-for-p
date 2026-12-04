import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { hashPassword, generateInviteCode, getSeedInviteCode } from "@/lib/utils/auth";
import { signSession } from "@/lib/utils/session";
import { rateLimit, clientIp, tooManyRequests } from "@/lib/utils/rateLimit";
import { toSafeErrorResponse } from "@/lib/utils/errors";

/**
 * Mobile-app registration (token based — no cookies). Mirrors the website's
 * /api/auth/register: invite code required, same validation, same table.
 * POST /api/app/auth/register { username, password, inviteCode } → { token, user }
 */
export async function POST(req: NextRequest) {
  try {
    const rl = await rateLimit(`appregister:ip:${clientIp(req)}`, 5, 60 * 60);
    if (!rl.allowed) return tooManyRequests(rl.retryAfter, "Too many sign-up attempts. Please try again later.");

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const parsed = z
      .object({
        username: z
          .string()
          .trim()
          .min(3, "Username must be at least 3 characters.")
          .max(20, "Username must be 20 characters or fewer.")
          .regex(/^[a-zA-Z0-9_-]+$/, "Username can only use letters, numbers, - and _."),
        password: z.string().min(8, "Password must be at least 8 characters.").max(200),
        inviteCode: z.string().trim().min(1, "An invite code is required."),
      })
      .safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid details." }, { status: 400 });
    }
    const { username, password, inviteCode } = parsed.data;

    let invitedBy: string | null = null;
    const seed = getSeedInviteCode();
    const usedSeed = seed !== null && inviteCode.toLowerCase() === seed.toLowerCase();

    if (!usedSeed) {
      const { data: inviter } = await supabase
        .from("arena_live_users")
        .select("id")
        .eq("invite_code", inviteCode)
        .maybeSingle();
      if (!inviter) return NextResponse.json({ error: "Invalid invite code." }, { status: 400 });
      invitedBy = (inviter as { id: string }).id;
    }

    const { data: existing } = await supabase
      .from("arena_live_users")
      .select("id")
      .ilike("username", username)
      .maybeSingle();
    if (existing) return NextResponse.json({ error: "That username is taken." }, { status: 409 });

    const passwordHash = await hashPassword(password);
    const inviteCodeNew = generateInviteCode();
    const { data: created, error } = await supabase
      .from("arena_live_users")
      .insert({
        username,
        password_hash: passwordHash,
        invite_code: inviteCodeNew,
        invited_by: invitedBy,
      } as never)
      .select("id, username, is_admin")
      .single();
    if (error || !created) throw new Error("Could not create account.");

    const user = created as { id: string; username: string; is_admin: boolean };
    const now = Date.now();
    const token = await signSession({
      userId: user.id,
      username: user.username,
      isAdmin: user.is_admin,
      issuedAt: now,
      expiresAt: now + 30 * 24 * 3600 * 1000,
    });
    return NextResponse.json({ token, user: { username: user.username, isAdmin: user.is_admin } });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
