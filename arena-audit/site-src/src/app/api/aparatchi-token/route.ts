// Aparatchii token proxy — the upstream token endpoint only returns
// CORS headers for its own origin, so the browser cannot read the signed
// URL directly from arenalive.ir. This endpoint forwards the video_url to
// token.php server-side and hands the JSON back to our players.
// The token itself is IP-bound to the *viewer* at play time (Wowza
// wmsAuthSign), but signing happens upstream regardless of caller IP —
// the viewer's player then streams hls2.xyz directly (no media relay).
export const runtime = "nodejs";

export async function POST(req: Request) {
  let videoUrl = "";
  try {
    const body = (await req.json()) as { url?: string };
    videoUrl = (body.url ?? "").trim();
  } catch {
    return Response.json({ error: "bad request" }, { status: 400 });
  }
  if (!/^https:\/\/[a-z0-9.-]*hls2\.xyz\/.+\.m3u8/i.test(videoUrl)) {
    return Response.json({ error: "unsupported url" }, { status: 400 });
  }
  try {
    const upstream = await fetch("https://www.aparatchii.com/token.php", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126 Safari/537.36",
        "Referer": "https://www.aparatchii.com/",
        "Origin": "https://www.aparatchii.com",
      },
      body: "video_url=" + encodeURIComponent(videoUrl),
      signal: AbortSignal.timeout(12000),
    });
    if (!upstream.ok) {
      return Response.json({ error: "upstream error" }, { status: 502 });
    }
    const data = (await upstream.json()) as { url?: string };
    if (!data.url) {
      return Response.json({ error: "no token" }, { status: 502 });
    }
    return Response.json(
      { url: data.url },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json({ error: "upstream unreachable" }, { status: 502 });
  }
}
