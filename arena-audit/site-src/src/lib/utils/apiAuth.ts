import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { signSession, verifySession, SessionPayload } from "@/lib/utils/session";

const COOKIE_NAME = "live_session";
const SESSION_DAYS = 30;

export async function getSession(req: NextRequest): Promise<SessionPayload | null> {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySession(token);
}

export async function requireUser(req: NextRequest) {
  const session = await getSession(req);
  if (!session) {
    return { error: NextResponse.json({ error: "Please sign in." }, { status: 401 }) as NextResponse };
  }
  return { session };
}

export async function requireAdmin(req: NextRequest) {
  const session = await getSession(req);
  if (!session) {
    return { error: NextResponse.json({ error: "Please sign in." }, { status: 401 }) as NextResponse };
  }
  if (!session.isAdmin) {
    return { error: NextResponse.json({ error: "Not authorized." }, { status: 403 }) as NextResponse };
  }
  return { session };
}

export async function attachSession(
  res: NextResponse,
  user: { id: string; username: string; is_admin: boolean }
): Promise<NextResponse> {
  const now = Date.now();
  const token = await signSession({
    userId: user.id,
    username: user.username,
    isAdmin: user.is_admin,
    issuedAt: now,
    expiresAt: now + SESSION_DAYS * 24 * 60 * 60 * 1000,
  });

  res.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
  return res;
}

export function clearSession(res: NextResponse): NextResponse {
  res.cookies.set(COOKIE_NAME, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}
