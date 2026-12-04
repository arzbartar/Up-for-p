import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Stable embed resolver for sportsonline channels.
 * sportsonline's third-party embed (dyncrutch.net) rotates its subdomain AND
 * path token periodically, so a stored absolute iframe URL goes stale within
 * hours. Instead the match stores THIS endpoint (?u=base64(channel.php)) and
 * every watch request re-resolves the CURRENT iframe URL from the channel
 * page and 302-redirects the browser's iframe to it.
 */

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0 Safari/537.36";

function allowedChannel(u: string): boolean {
  try {
    const host = new URL(u).hostname;
    return host === "ww1.sportsonnline.click" || host.endsWith(".sportsonline.st") || host.endsWith(".sportsonnline.click");
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get("u") ?? "";
  let channel = "";
  try {
    channel = Buffer.from(raw, "base64url").toString("utf8");
  } catch {}
  if (!channel || !allowedChannel(channel)) {
    return NextResponse.json({ error: "Bad channel." }, { status: 400 });
  }
  try {
    const res = await fetch(channel, {
      headers: { "User-Agent": UA, Referer: "https://sportsonline.st/" },
      signal: AbortSignal.timeout(15000),
      redirect: "follow",
    });
    if (!res.ok) return NextResponse.json({ error: `Channel ${res.status}` }, { status: 502 });
    const html = await res.text();
    const iframe = html.match(/<iframe[^>]*src="(https?:\/\/[^"]+)"/)?.[1];
    if (!iframe) return NextResponse.json({ error: "No iframe found." }, { status: 502 });
    return NextResponse.redirect(iframe, 302);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Resolve failed." },
      { status: 502 }
    );
  }
}
