import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { verifyPassword } from "@/lib/utils/auth";
import { attachSession } from "@/lib/utils/apiAuth";
import { toSafeErrorResponse } from "@/lib/utils/errors";
import { rateLimit, clientIp, tooManyRequests } from "@/lib/utils/rateLimit";

const loginInput = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const parsed = loginInput.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter your username and password." }, { status: 400 });
    }

    // Brute-force protection: per IP (20 tries / 15 min) and per username
    // (8 tries / 15 min, so one account can't be hammered from many IPs).
    const ip = clientIp(req);
    const byIp = await rateLimit(`login:ip:${ip}`, 20, 15 * 60);
    if (!byIp.allowed) return tooManyRequests(byIp.retryAfter);
    const byUser = await rateLimit(`login:user:${parsed.data.username.toLowerCase()}`, 8, 15 * 60);
    if (!byUser.allowed) return tooManyRequests(byUser.retryAfter);

    const { data } = await supabase
      .from("arena_live_users")
      .select("id, username, password_hash, is_admin, invite_code")
      .ilike("username", parsed.data.username)
      .maybeSingle();

    const user = data as
      | { id: string; username: string; password_hash: string | null; is_admin: boolean; invite_code: string }
      | null;

    // Same message whether the username or the password was wrong, so this
    // can't be used to find out which usernames exist.
    const invalid = NextResponse.json({ error: "Incorrect username or password." }, { status: 401 });
    if (!user) return invalid;

    if (!user.password_hash) {
      return NextResponse.json(
        { error: "This account uses Google sign-in — use the Google button instead." },
        { status: 401 }
      );
    }

    const ok = await verifyPassword(parsed.data.password, user.password_hash);
    if (!ok) return invalid;

    const res = NextResponse.json({
      username: user.username,
      inviteCode: user.invite_code,
      isAdmin: user.is_admin,
    });
    return attachSession(res, user);
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
