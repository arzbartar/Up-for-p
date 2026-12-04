import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const isDev = process.env.NODE_ENV !== "production";

// Content-Security-Policy tuned for a streaming site:
// - media/connect/img allow any https origin, because stream sources and
//   logos are admin-entered and can live anywhere (http sources are already
//   rewritten to our own /api/stream proxy).
// - frames allow any https origin for admin-pasted embeds.
// - scripts: our origin + Cloudflare analytics + admin-pasted AD NETWORK
//   scripts (Adsterra/Monetag/etc). Ad networks serve their loaders from
//   rotating domains (czernik.org, adsco.re, …), so we allow https: for
//   scripts rather than whitelisting each network's domains. 'unsafe-inline'
//   is needed for Next.js' inline bootstrap scripts and JSON-LD.
// - object/base/form/frame-ancestors are locked down hard.
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} https: http:`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' https: data: blob:",
  "media-src 'self' https: blob: data:",
  "connect-src 'self' https: wss:",
  "frame-src https:",
  "worker-src 'self' blob:",
  "font-src 'self' data: https://fonts.gstatic.com https:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://accounts.google.com",
  "frame-ancestors 'none'",
].join("; ");

export async function middleware(req: NextRequest) {
  // Localized match-page mirrors: /ar/matches/x and /fa/matches/x render the
  // canonical English match page (same route) — the page reads the locale
  // from the x-arena-locale header to translate the SEO prose block.
  const m = req.nextUrl.pathname.match(/^\/(ar|fa)\/(matches(?:\/[^/]+\/summary)?|results)(\/|$)/);
  let res: NextResponse;
  if (m) {
    const headers = new Headers(req.headers);
    headers.set("x-arena-locale", m[1]);
    headers.set("x-arena-mirror", "1");
    const url = req.nextUrl.clone();
    url.pathname = req.nextUrl.pathname.replace(/^\/(ar|fa)/, "");
    res = NextResponse.rewrite(url, { request: { headers } });
  } else {
    res = NextResponse.next();
  }

  res.headers.set("Content-Security-Policy", CSP);
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), interest-cohort=()");
  res.headers.set("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  if (!isDev && req.nextUrl.protocol === "https:") {
    res.headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }

  return adminGate(req, res);
}

export const config = {
  // Skip static assets: they don't need these headers and it saves Worker CPU.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon|apple-touch-icon|og-image|logo|manifest.json|sw.js).*)"],
};

// Admin gate: /admin without a valid admin session returns a blank 404 so
// scanners can't even discover the panel exists. With a session it passes
// through (the page + every /api/admin route still re-check the session).
export async function adminGate(req: NextRequest, res: NextResponse): Promise<NextResponse> {
  if (req.nextUrl.pathname !== "/admin") return res;
  const token = req.cookies.get("live_session")?.value;
  let session = null;
  if (token) {
    try {
      const { verifySession } = await import("@/lib/utils/session");
      session = await verifySession(token);
    } catch { session = null; }
  }
  if (!session || !session.isAdmin) {
    return new NextResponse("Not found", { status: 404 });
  }
  return res;
}
