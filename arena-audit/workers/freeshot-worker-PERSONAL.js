// arena-freeshot — freeshot.live stream resolver (v1)
// Resolves a channel page → embed/*.php → wideiptv.top/player/<SLUG> → fresh
// token m3u8, then 302-redirects the caller to it. The CDN (cdn.hdm1.net)
// blocks datacenter IPs, so the PLAYER must fetch the redirected URL from a
// residential/mobile IP — this worker only fetches HTML (freeshot/wideiptv),
// never the stream itself.
//
// Endpoints:
//   /resolve/<slug>/<idx>   → 302 to fresh m3u8 (idx optional, default 1)
//   /list?q=<term>          → JSON list of channel slugs from a search page
//   /health
// Optional anti-abuse: KEY=<secret> query or header X-Key (set KEY secret).
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const key = env.KEY || "";
    if (key) {
      const given = url.searchParams.get("key") || req.headers.get("x-key") || "";
      if (given !== key) return J({ error: "unauthorized" }, 401);
    }
    if (url.pathname === "/health") return J({ ok: true, service: "arena-freeshot", time: Date.now() });

    if (url.pathname.startsWith("/list")) {
      const q = url.searchParams.get("q") || "sport";
      const html = await fetchText(`https://freeshot.live/search?s=${encodeURIComponent(q)}`);
      if (!html) return J({ error: "fetch failed" }, 502);
      const seen = {};
      for (const m of html.matchAll(/\/live-tv\/([a-z0-9\-]+)\/(\d+)/g)) seen[m[1]] = Number(m[2]);
      return J({ channels: Object.entries(seen).map(([slug, idx]) => ({ slug, idx })) });
    }

    const m = url.pathname.match(/^\/resolve\/([a-z0-9\-]+)(?:\/(\d+))?$/i);
    if (!m) return J({ error: "usage: /resolve/<slug>[/<idx>]" }, 400);
    const slug = m[1], idx = m[2] || "1";

    try {
      const stream = await resolveStream(slug, idx);
      if (!stream) return J({ error: "no stream found" }, 404);
      // 302 — player follows from a residential IP (CDN blocks datacenters).
      return new Response(null, {
        status: 302,
        headers: { Location: stream, "Cache-Control": "no-store" },
      });
    } catch (e) {
      return J({ error: "resolve failed", detail: String(e).slice(0, 120) }, 502);
    }
  },
};

const BUA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

async function fetchText(u, ref = "https://freeshot.live/") {
  const r = await fetch(u, {
    headers: {
      "User-Agent": BUA,
      "Referer": ref,
      "Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      "Sec-Fetch-Dest": "iframe",
      "Sec-Fetch-Mode": "navigate",
      "Sec-Fetch-Site": "cross-site",
      "X-Requested-With": "XMLHttpRequest",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(15000),
    cf: { cacheTtl: 0 },
  });
  if (!r.ok) throw new Error("HTTP " + r.status + " @ " + new URL(u).host);
  return await r.text();
}

async function resolveStream(slug, idx) {
  // 1) channel page → embed/*.php
  const page = await fetchText(`https://freeshot.live/live-tv/${slug}/${idx}`);
  if (!page) throw new Error("channel page fetch failed");
  const emb = page.match(/embed\/([A-Za-z0-9_]+\.php)/);
  if (!emb) throw new Error("no embed iframe on page");

  // 2) embed page → wideiptv player iframe
  const embHtml = await fetchText(`https://freeshot.live/embed/${emb[1]}`);
  if (!embHtml) throw new Error("embed fetch failed");
  const ifr = embHtml.match(/\/\/([a-z0-9.\-]+)\/player\/([A-Za-z0-9_]+)/);
  if (!ifr) throw new Error("no player iframe");

  // 3) player page → config.streamUrl. wideiptv.top 403s CF-worker egress,
  // so fall back to the Google-Translate passthrough (same origin trick).
  let pl = null;
  try {
    pl = await fetchText(`https://${ifr[1]}/player/${ifr[2]}`, "https://freeshot.live/embed/");
  } catch (e) {
    pl = await fetchText(
      `https://${ifr[1].replace(/\./g, "-")}.translate.goog/player/${ifr[2]}?_x_tr_sl=en&_x_tr_tl=es&_x_tr_hl=en`,
      "https://freeshot.live/embed/",
    );
  }
  if (!pl) throw new Error("player fetch failed");
  const sm = pl.match(/streamUrl:\s*"([^"]+)"/);
  if (!sm) throw new Error("no streamUrl");
  return sm[1].replace(/\\\//g, "/");
}

const J = (o, s = 200) =>
  new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json" } });
