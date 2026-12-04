import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { attachSession } from "@/lib/utils/apiAuth";
import { generateInviteCode } from "@/lib/utils/auth";
import { maybeGrantReferralReward } from "@/lib/utils/referralReward";

interface GoogleUserInfo {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
}

function fail(origin: string, reason: string) {
  return NextResponse.redirect(`${origin}/signin?error=${encodeURIComponent(reason)}`);
}

// "Continue with Google" — step 2. Google redirects back here with a
// short-lived ?code=; we exchange it for the user's Google profile, then
// find or create the matching arena_live_users row. This is the one path
// into the app that doesn't need an invite code — verifying a real Google
// account is treated as sufficient instead.
export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return fail(origin, "not_configured");

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const expectedState = req.cookies.get("google_oauth_state")?.value;
  if (!code || !state || !expectedState || state !== expectedState) {
    return fail(origin, "invalid_state");
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });
    if (!tokenRes.ok) return fail(origin, "token_exchange_failed");
    const tokens = (await tokenRes.json()) as { access_token: string };

    const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!profileRes.ok) return fail(origin, "profile_fetch_failed");
    const profile = (await profileRes.json()) as GoogleUserInfo;
    if (!profile.email || profile.email_verified === false) return fail(origin, "email_not_verified");

    const supabase = getSupabaseServerClient();
    if (!supabase) return fail(origin, "not_configured");

    // 1. Already linked to this Google account?
    const { data: byGoogle } = await supabase
      .from("arena_live_users")
      .select("id, username, is_admin, invite_code")
      .eq("google_id", profile.sub)
      .maybeSingle();

    let user = byGoogle as { id: string; username: string; is_admin: boolean; invite_code: string } | null;

    if (!user) {
      // 2. An existing password account with the same email — link Google
      // to it instead of creating a duplicate account.
      const { data: byEmail } = await supabase
        .from("arena_live_users")
        .select("id, username, is_admin, invite_code")
        .ilike("email", profile.email)
        .is("google_id", null)
        .maybeSingle();

      if (byEmail) {
        const linked = byEmail as { id: string; username: string; is_admin: boolean; invite_code: string };
        await supabase.from("arena_live_users").update({ google_id: profile.sub } as never).eq("id", linked.id);
        user = linked;
      }
    }

    // Referral: resolve the arena_referral cookie (set at /api/auth/google)
    // into an inviter id for brand-new accounts only.
    let invitedBy: string | null = null;
    const referralCode = req.cookies.get("arena_referral")?.value;
    if (!user && referralCode) {
      const { data: inviter } = await supabase
        .from("arena_live_users")
        .select("id")
        .ilike("invite_code", referralCode)
        .maybeSingle();
      invitedBy = (inviter as { id: string } | null)?.id ?? null;
    }

    // Referral already resolved above.
    if (!user) {
      // 3. Brand new account — no invite code needed for Google sign-up.
      const base = (profile.name || profile.email.split("@")[0])
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, "")
        .slice(0, 15) || "member";

      let created: { id: string; username: string; is_admin: boolean; invite_code: string } | null = null;
      for (let attempt = 0; attempt < 6 && !created; attempt++) {
        const candidateUsername = attempt === 0 ? base : `${base}${Math.floor(1000 + Math.random() * 9000)}`;
        const { data, error } = await supabase
          .from("arena_live_users")
          .insert({
            username: candidateUsername,
            password_hash: null,
            display_name: profile.name || candidateUsername,
            email: profile.email,
            google_id: profile.sub,
            invite_code: generateInviteCode(),
            invited_by: invitedBy,
          } as never)
          .select("id, username, is_admin, invite_code")
          .single();

        if (!error && data) {
          created = data as typeof created;
          break;
        }
        if (error && (error as { code?: string }).code !== "23505") {
          return fail(origin, "account_creation_failed");
        }
      }
      if (!created) return fail(origin, "account_creation_failed");
      user = created;
      if (invitedBy) void maybeGrantReferralReward(invitedBy);
    }

    const res = NextResponse.redirect(`${origin}/matches`);
    res.cookies.set("google_oauth_state", "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
    res.cookies.set("arena_referral", "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
    return attachSession(res, user);
  } catch {
    return fail(origin, "unexpected_error");
  }
}
