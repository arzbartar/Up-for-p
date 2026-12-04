import { NextRequest, NextResponse } from "next/server";

// "Continue with Google" — step 1. We build our own redirect to Google's
// consent screen rather than pulling in a full auth library (e.g.
// NextAuth), since this app already has its own lightweight signed-cookie
// session (see session.ts) and only needs the OAuth handshake itself.
export async function GET(req: NextRequest) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId || clientId.startsWith("REPLACE_WITH")) {
    return NextResponse.json({ error: "Google sign-in isn't configured yet." }, { status: 503 });
  }

  const origin = req.nextUrl.origin;
  const redirectUri = `${origin}/api/auth/google/callback`;

  // Random CSRF guard — verified against the cookie on callback so a
  // forged callback request can't log someone into an attacker's account.
  const state = crypto.randomUUID();

  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "openid email profile");
  url.searchParams.set("state", state);
  url.searchParams.set("prompt", "select_account");

  const res = NextResponse.redirect(url.toString());
  // Referral: /api/auth/google?invite=CODE — carried through the OAuth round
  // trip via a short-lived cookie so brand-new Google accounts credit their
  // inviter (password registration reads it from the form instead).
  const invite = req.nextUrl.searchParams.get("invite");
  if (invite && /^[A-Za-z0-9_-]{4,32}$/.test(invite)) {
    res.cookies.set("arena_referral", invite, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 600,
    });
  }
  res.cookies.set("google_oauth_state", state, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600, // 10 minutes — just long enough to complete the redirect round trip.
  });
  return res;
}
