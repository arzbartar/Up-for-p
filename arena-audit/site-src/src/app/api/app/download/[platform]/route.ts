// Download endpoints for the /app page. The GitHub releases repo is PRIVATE
// so the page cannot link straight to release assets — this route proxies
// the fetch server-side using GH_RELEASE_TOKEN and streams the APK/EXE to
// the viewer (with a short cache). No token ever reaches the client.
export const runtime = "nodejs";

const REPO = "arzbartar/arenalive-app";

const ASSETS: Record<string, { tag: string; file: string; type: string }> = {
  android: { tag: "android-v50", file: "arena-live-android-v3.1.49.apk", type: "application/vnd.android.package-archive" },
  "android-tv": { tag: "android-v50", file: "arena-live-android-v3.1.49.apk", type: "application/vnd.android.package-archive" },
  windows: { tag: "windows-v56", file: "arena-live-setup-v3.1.48.exe", type: "application/octet-stream" },
};

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ platform: string }> },
) {
  const { platform } = await params;
  const cfg = ASSETS[platform];
  if (!cfg) {
    return Response.json({ error: "unknown platform" }, { status: 404 });
  }
  const token = process.env.GH_RELEASE_TOKEN || "";
  if (!token) {
    return Response.json({ error: "server misconfigured" }, { status: 503 });
  }
  // One-off sanity diagnostics (masked — never echoes the token itself):
  // tprefix/tparam help see WHICH value the worker actually has.
  const diag = {
    tprefix: token.slice(0, 4),
    tlen: token.length,
    thasspace: /\s/.test(token),
  };
  if (diag.thasspace || diag.tlen < 20) {
    return Response.json(
      { error: "token looks wrong", ...diag },
      { status: 503 },
    );
  }
  const assetUrl = `https://api.github.com/repos/${REPO}/releases/tags/${cfg.tag}`;
  try {
    const meta = await fetch(assetUrl, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        // GitHub REJECTS requests without a User-Agent (403 "administrative
        // rules") — CF Workers fetch sends none, so set one explicitly.
        "User-Agent": "arenalive-site",
      },
      signal: AbortSignal.timeout(15000),
    });
    if (!meta.ok) {
      // Diagnostic-safe: status + a masked hint of what GitHub said (no token/URL leaks).
      const body = await meta.text().catch(() => "");
      const hint = body.includes("Resource not accessible")
        ? "no-scope"
        : body.includes("Bad credentials")
          ? "bad-token"
          : body.includes("rate limit")
            ? "rate-limit"
            : body.slice(0, 60);
      return Response.json(
        { error: "release not found", upstream: meta.status, hint },
        { status: 404 },
      );
    }
    const rel = (await meta.json()) as {
      assets?: { name: string; url: string }[];
    };
    const asset = rel.assets?.find((a) => a.name === cfg.file);
    if (!asset) {
      return Response.json({ error: "asset not found" }, { status: 404 });
    }
    const bin = await fetch(asset.url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/octet-stream",
        "User-Agent": "arenalive-site",
      },
      signal: AbortSignal.timeout(600000),
    });
    if (!bin.ok || !bin.body) {
      return Response.json({ error: "download failed" }, { status: 502 });
    }
    return new Response(bin.body, {
      headers: {
        "Content-Type": cfg.type,
        "Content-Disposition": `attachment; filename="${cfg.file}"`,
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return Response.json({ error: "upstream error" }, { status: 502 });
  }
}
