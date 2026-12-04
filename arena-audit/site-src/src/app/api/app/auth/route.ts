import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { verifyPassword } from "@/lib/utils/auth";
import { signSession, verifySession } from "@/lib/utils/session";
import { rateLimit, clientIp, tooManyRequests } from "@/lib/utils/rateLimit";
import { toSafeErrorResponse } from "@/lib/utils/errors";

/**
 * Mobile-app auth (token based — no cookies).
 * POST /api/app/auth/login  { username, password } → { token, user }
 * The token is the same HMAC session the website uses; the app sends it as
 * `Authorization: Bearer <token>` on every /api/app/* call.
 */

export async function POST(req: NextRequest) {
  try {
    const parsed = z
      .object({ username: z.string().trim().min(1), password: z.string().min(1) })
      .safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter your username and password." }, { status: 400 });
    }

    const ip = clientIp(req);
    const byIp = await rateLimit(`applogin:ip:${ip}`, 20, 15 * 60);
    if (!byIp.allowed) return tooManyRequests(byIp.retryAfter);
    const byUser = await rateLimit(`applogin:user:${parsed.data.username.toLowerCase()}`, 8, 15 * 60);
    if (!byUser.allowed) return tooManyRequests(byUser.retryAfter);

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const { data } = await supabase
      .from("arena_live_users")
      .select("id, username, password_hash, is_admin, invite_code")
      .ilike("username", parsed.data.username)
      .maybeSingle();

    const invalid = NextResponse.json({ error: "Incorrect username or password." }, { status: 401 });
    if (!data) return invalid;
    const user = data as { id: string; username: string; password_hash: string | null; is_admin: boolean; invite_code: string };
    if (!user.password_hash) {
      return NextResponse.json({ error: "This account uses Google sign-in on the website." }, { status: 401 });
    }
    if (!(await verifyPassword(parsed.data.password, user.password_hash))) return invalid;

    const now = Date.now();
    const token = await signSession({
      userId: user.id,
      username: user.username,
      isAdmin: user.is_admin,
      issuedAt: now,
      expiresAt: now + 30 * 24 * 3600 * 1000,
    });

    return NextResponse.json({
      token,
      user: { username: user.username, inviteCode: user.invite_code, isAdmin: user.is_admin },
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

/** GET with Bearer token → session check (used by the app on resume). */
export async function GET(req: NextRequest) {
  try {
    const auth = req.headers.get("authorization") || "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (!token) return NextResponse.json({ error: "no token" }, { status: 401 });
    const session = await verifySession(token);
    if (!session || session.expiresAt < Date.now()) {
      return NextResponse.json({ error: "expired" }, { status: 401 });
    }
    return NextResponse.json({ user: { username: session.username, isAdmin: session.isAdmin } });
  } catch {
    return NextResponse.json({ error: "invalid token" }, { status: 401 });
  }
}

export async function DELETE() {
  return NextResponse.json({ ok: true });
}
