/**
 * Arena Live — App Worker (Cloudflare Worker #2, separate CF account)
 * ===================================================================
 * Serves the Android app: feed, match detail, channels, and signed
 * 60-minute stream redirects. Video NEVER passes through this worker —
 * /s/<token> 302-redirects the player straight to the IPTV panel.
 *
 * Deploy (dashboard, no CLI):
 *   1. CF dashboard → Workers & Pages → Create Worker → paste this file.
 *   2. Settings → Variables (type = Text):
 *        SYNC_SECRET — same value as APP_WORKER_SECRET on the site project
 *   3. Storage & Databases → KV → Create namespace → bind name APP_DATA.
 *   4. On the SITE project (CF dashboard), add env vars:
 *        APP_WORKER_URL    = https://<this-worker>.<subdomain>.workers.dev
 *        APP_WORKER_SECRET = same SYNC_SECRET
 *   5. Site admin → Settings → "Sync all to App Worker".
 */

const HEX = "0123456789abcdef";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "OPTIONS") return cors(json({}, 204));

    try {
      // ── 1. Admin sync (push from the site) ─────────────────────────
      if (path === "/sync" && request.method === "POST") {
        if (request.headers.get("x-app-sync-key") !== env.SYNC_SECRET) {
          return json({ error: "unauthorized" }, 401);
        }
        const body = await request.json();
        if (body.mode === "single" && body.match) {
          await env.APP_DATA.put(`match:${body.match.id}`, JSON.stringify(body.match));
          await env.APP_DATA.put("last_sync", new Date().toISOString());
          return json({ ok: true, stored: 1 });
        }
        if (body.mode === "full") {
          const matches = body.matches || [];
          await env.APP_DATA.put("feed", JSON.stringify({
            matches, synced_at: body.synced_at,
          }));
          for (const m of matches) {
            await env.APP_DATA.put(`match:${m.id}`, JSON.stringify(m));
          }
          await env.APP_DATA.put("channels", JSON.stringify(body.channels || []));
          await env.APP_DATA.put("last_sync", new Date().toISOString());
          return json({ ok: true, stored: matches.length });
        }
        return json({ error: "bad_mode" }, 400);
      }

      // ── 2. Feed ────────────────────────────────────────────────────
      if (path === "/feed" && request.method === "GET") {
        const raw = await env.APP_DATA.get("feed");
        if (!raw) return json({ error: "not_synced" }, 503);
        const feed = JSON.parse(raw);
        // full=1 → the site backend (proxy for the Android app) reads the
        // stored rows verbatim, so the site can keep its exact response
        // shape without touching Supabase. KV read stays free-tier friendly.
        if (url.searchParams.get("full") === "1") {
          // App-feed window: like the site's Supabase query — only matches
          // from -3h to +36h, not ended, show_on_app enabled, sorted asc.
          const now = Date.now();
          const since = new Date(now - 3 * 3600 * 1000).toISOString();
          const until = new Date(now + 36 * 3600 * 1000).toISOString();
          const rows = (feed.matches || [])
            .filter((m) => {
              const ko = String(m.kickoff_at || "");
              if (!ko) return false;
              if (ko < since || ko > until) return false;
              if (String(m.status) === "ended") return false;
              if (m.show_on_app === false) return false;
              return true;
            })
            .sort((a, b) => String(a.kickoff_at).localeCompare(String(b.kickoff_at)))
            .slice(0, 100);
          return cors(json({ matches: rows, synced_at: feed.synced_at }));
        }
        return cors(json({
          matches: (feed.matches || []).map(shrinkMatch),
          synced_at: feed.synced_at,
        }));
      }
      // ── 3. Match detail (streams replaced with signed tokens) ──────
      let m = path.match(/^\/match\/([^/]+)$/);
      if (m && request.method === "GET") {
        const raw = await env.APP_DATA.get(`match:${m[1]}`);
        if (!raw) return json({ error: "not_found" }, 404);
        const d = JSON.parse(raw);
        const lastSync = await env.APP_DATA.get("last_sync");
        return cors(json({
          id: d.id,
          title: d.title,
          competition: d.competition,
          kickoff_at: d.kickoff_at,
          status: d.status,
          thumbnail_url: d.thumbnail_url,
          description: d.app_description || d.meta_description || null,
          recap: d.recap || null,
          recap_video_url: await signTarget(d.recap_video_url || d.app_video_url, env, url.origin),
          app_only: d.app_only === true,
          synced_at: lastSync || null,
          headers: {
            referer: d.app_referer || null,
            origin: d.app_origin || null,
            user_agent: d.app_user_agent || null,
          },
          streams: await buildStreams(d, env, url.origin),
        }));
      }

      // ── 3b. Raw stored match row (for the site backend proxy) ──────
      m = path.match(/^\/match-full\/([^/]+)$/);
      if (m && request.method === "GET") {
        let raw = await env.APP_DATA.get(`match:${m[1]}`);
        if (!raw) {
          const feedRaw = await env.APP_DATA.get("feed");
          if (feedRaw) {
            const row = (JSON.parse(feedRaw).matches || []).find((x) => x.id === m[1]);
            if (row) raw = JSON.stringify(row);
          }
        }
        if (!raw) return json({ error: "not_found" }, 404);
        return cors(json({ match: JSON.parse(raw) }));
      }

      // ── 4. Channels ────────────────────────────────────────────────
      if (path === "/channels" && request.method === "GET") {
        const raw = await env.APP_DATA.get("channels");
        if (!raw) return json({ error: "not_synced" }, 503);
        // full=1 → raw stored rows for the site backend proxy (no signing).
        if (url.searchParams.get("full") === "1") {
          return cors(json({ channels: JSON.parse(raw) }));
        }
        const out = [];
        for (const c of JSON.parse(raw)) {
          out.push({
            id: c.id,
            name: c.name,
            category: c.category,
            logo: c.logo_url,
            description: c.app_description || null,
            headers: {
              referer: c.app_referer || null,
              origin: c.app_origin || null,
              user_agent: c.app_user_agent || null,
            },
            hls: c.hls_url
            ? (c.hls_url.includes("hls2.xyz") || c.hls_url.includes("aparatchii.com")
                // Aparatchii (hls2.xyz): wmsAuthSign is IP-bound to whoever
                // fetches token.php — a /s/ redirect hands the viewer a token
                // signed from THIS worker's IP and the CDN 403s it. Send the
                // RAW url + token_source so the app signs from its own IP.
                ? c.hls_url
                : await signTarget(c.hls_url, env, url.origin))
            : null,
          ...(c.hls_url && (c.hls_url.includes("hls2.xyz") || c.hls_url.includes("aparatchii.com"))
            ? { token_source: "aparatchii" }
            : {}),
          });
        }
        return cors(json({ channels: out }));
      }

      // ── 5. Signed redirect — the ONLY place the panel URL appears ──
      m = path.match(/^\/s\/([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/);
      if (m && request.method === "GET") {
        try {
          const [ivB64, ctB64] = m[1].split(".");
          const dec = (u) => Uint8Array.from(atob(u.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
          const key = await tokenKey(env);
          const plain = await crypto.subtle.decrypt(
            { name: "AES-GCM", iv: dec(ivB64) },
            key,
            dec(ctB64),
          );
          const { t: target, exp } = JSON.parse(new TextDecoder().decode(plain));
          if (!target || Date.now() > exp) return new Response("Link expired", { status: 410 });
          return Response.redirect(target, 302);
        } catch {
          return new Response("Link expired", { status: 410 });
        }
      }

      if (path === "/health") return cors(json({ ok: true }));

      return json({ error: "not_found" }, 404);
    } catch (e) {
      return json({ error: "internal" }, 500);
    }
  },
};

// ── helpers ──────────────────────────────────────────────────────────

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function cors(resp) {
  resp.headers.set("Access-Control-Allow-Origin", "*");
  resp.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  resp.headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
  return resp;
}

function shrinkMatch(m) {
  return {
    id: m.id,
    title: m.title,
    format: m.format,
    home_team: m.home_team,
    away_team: m.away_team,
    competition: m.competition,
    kickoff_at: m.kickoff_at,
    status: m.status,
    thumbnail_url: m.thumbnail_url,
    app_only: m.app_only === true,
    has_stream: !!(m.app_video_url || m.app_m3u8_main || m.app_m3u8_persian),
  };
}

async function buildStreams(d, env, origin) {
  const out = [];
  const mainHeaders = {
    referer: d.app_referer || null,
    origin: d.app_origin || null,
    user_agent: d.app_user_agent || null,
  };
  const persianHeaders = {
    referer: d.app_referer_persian || mainHeaders.referer,
    origin: d.app_origin_persian || mainHeaders.origin,
    user_agent: d.app_user_agent_persian || mainHeaders.user_agent,
  };
  const push = async (label, u, headers) => {
    if (!u) return;
    out.push({ kind: "hls", label, url: await signTarget(u, env, origin), headers });
  };
  await push("Main", d.app_m3u8_main, mainHeaders);
  await push("Persian", d.app_m3u8_persian, persianHeaders);
  if (!out.length) await push("Main", d.app_video_url, mainHeaders);
  return out;
}

/**
 * Stateless signed token (v3): AES-GCM encrypt {target, exp} with a key
 * derived from SYNC_SECRET. No KV writes — signing is pure CPU (~1ms), so
 * /channels with 77 channels stays fast and the free-tier KV write quota
 * is untouched. Token = base64url(iv + ciphertext). /s/<token> decrypts.
 */
const TOKEN_TTL_MS = 60 * 60 * 1000; // 60 min

let _keyCache = { secret: null, key: null };
async function tokenKey(env) {
  const secret = env.SYNC_SECRET || "arena-dev-secret";
  if (_keyCache.secret === secret && _keyCache.key) return _keyCache.key;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  const key = await crypto.subtle.importKey("raw", digest, "AES-GCM", false, ["encrypt", "decrypt"]);
  _keyCache = { secret, key };
  return key;
}

function b64url(buf) {
  let s = "";
  const b = new Uint8Array(buf);
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function signTarget(target, env, origin) {
  if (!target) return null;
  // Absolute app-hosted file (uploaded recap) — pass through, no signing.
  if (target.startsWith("/")) return target;
  const key = await tokenKey(env);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const payload = new TextEncoder().encode(
    JSON.stringify({ t: target, exp: Date.now() + TOKEN_TTL_MS }),
  );
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, payload);
  const tok = b64url(iv) + "." + b64url(ct);
  return origin + "/s/" + tok;
}

function randomHex(n) {
  const buf = new Uint8Array(n);
  crypto.getRandomValues(buf);
  let s = "";
  for (const b of buf) s += HEX[b & 15] + HEX[(b >> 4) & 15];
  return s.slice(0, n);
}
