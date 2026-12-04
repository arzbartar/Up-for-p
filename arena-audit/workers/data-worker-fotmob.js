// MD5 — blueimp-md5 (MIT) inline, UMD wrapper stripped for Workers
'use strict'

/**
 * Add integers, wrapping at 2^32.
 * This uses 16-bit operations internally to work around bugs in interpreters.
 *
 * @param {number} x First integer
 * @param {number} y Second integer
 * @returns {number} Sum
 */
function safeAdd(x, y) {
  var lsw = (x & 0xffff) + (y & 0xffff)
  var msw = (x >> 16) + (y >> 16) + (lsw >> 16)
  return (msw << 16) | (lsw & 0xffff)
}

/**
 * Bitwise rotate a 32-bit number to the left.
 *
 * @param {number} num 32-bit number
 * @param {number} cnt Rotation count
 * @returns {number} Rotated number
 */
function bitRotateLeft(num, cnt) {
  return (num << cnt) | (num >>> (32 - cnt))
}

/**
 * Basic operation the algorithm uses.
 *
 * @param {number} q q
 * @param {number} a a
 * @param {number} b b
 * @param {number} x x
 * @param {number} s s
 * @param {number} t t
 * @returns {number} Result
 */
function md5cmn(q, a, b, x, s, t) {
  return safeAdd(bitRotateLeft(safeAdd(safeAdd(a, q), safeAdd(x, t)), s), b)
}
/**
 * Basic operation the algorithm uses.
 *
 * @param {number} a a
 * @param {number} b b
 * @param {number} c c
 * @param {number} d d
 * @param {number} x x
 * @param {number} s s
 * @param {number} t t
 * @returns {number} Result
 */
function md5ff(a, b, c, d, x, s, t) {
  return md5cmn((b & c) | (~b & d), a, b, x, s, t)
}
/**
 * Basic operation the algorithm uses.
 *
 * @param {number} a a
 * @param {number} b b
 * @param {number} c c
 * @param {number} d d
 * @param {number} x x
 * @param {number} s s
 * @param {number} t t
 * @returns {number} Result
 */
function md5gg(a, b, c, d, x, s, t) {
  return md5cmn((b & d) | (c & ~d), a, b, x, s, t)
}
/**
 * Basic operation the algorithm uses.
 *
 * @param {number} a a
 * @param {number} b b
 * @param {number} c c
 * @param {number} d d
 * @param {number} x x
 * @param {number} s s
 * @param {number} t t
 * @returns {number} Result
 */
function md5hh(a, b, c, d, x, s, t) {
  return md5cmn(b ^ c ^ d, a, b, x, s, t)
}
/**
 * Basic operation the algorithm uses.
 *
 * @param {number} a a
 * @param {number} b b
 * @param {number} c c
 * @param {number} d d
 * @param {number} x x
 * @param {number} s s
 * @param {number} t t
 * @returns {number} Result
 */
function md5ii(a, b, c, d, x, s, t) {
  return md5cmn(c ^ (b | ~d), a, b, x, s, t)
}

/**
 * Calculate the MD5 of an array of little-endian words, and a bit length.
 *
 * @param {Array} x Array of little-endian words
 * @param {number} len Bit length
 * @returns {Array<number>} MD5 Array
 */
function binlMD5(x, len) {
  /* append padding */
  x[len >> 5] |= 0x80 << len % 32
  x[(((len + 64) >>> 9) << 4) + 14] = len

  var i
  var olda
  var oldb
  var oldc
  var oldd
  var a = 1732584193
  var b = -271733879
  var c = -1732584194
  var d = 271733878

  for (i = 0; i < x.length; i += 16) {
    olda = a
    oldb = b
    oldc = c
    oldd = d

    a = md5ff(a, b, c, d, x[i], 7, -680876936)
    d = md5ff(d, a, b, c, x[i + 1], 12, -389564586)
    c = md5ff(c, d, a, b, x[i + 2], 17, 606105819)
    b = md5ff(b, c, d, a, x[i + 3], 22, -1044525330)
    a = md5ff(a, b, c, d, x[i + 4], 7, -176418897)
    d = md5ff(d, a, b, c, x[i + 5], 12, 1200080426)
    c = md5ff(c, d, a, b, x[i + 6], 17, -1473231341)
    b = md5ff(b, c, d, a, x[i + 7], 22, -45705983)
    a = md5ff(a, b, c, d, x[i + 8], 7, 1770035416)
    d = md5ff(d, a, b, c, x[i + 9], 12, -1958414417)
    c = md5ff(c, d, a, b, x[i + 10], 17, -42063)
    b = md5ff(b, c, d, a, x[i + 11], 22, -1990404162)
    a = md5ff(a, b, c, d, x[i + 12], 7, 1804603682)
    d = md5ff(d, a, b, c, x[i + 13], 12, -40341101)
    c = md5ff(c, d, a, b, x[i + 14], 17, -1502002290)
    b = md5ff(b, c, d, a, x[i + 15], 22, 1236535329)

    a = md5gg(a, b, c, d, x[i + 1], 5, -165796510)
    d = md5gg(d, a, b, c, x[i + 6], 9, -1069501632)
    c = md5gg(c, d, a, b, x[i + 11], 14, 643717713)
    b = md5gg(b, c, d, a, x[i], 20, -373897302)
    a = md5gg(a, b, c, d, x[i + 5], 5, -701558691)
    d = md5gg(d, a, b, c, x[i + 10], 9, 38016083)
    c = md5gg(c, d, a, b, x[i + 15], 14, -660478335)
    b = md5gg(b, c, d, a, x[i + 4], 20, -405537848)
    a = md5gg(a, b, c, d, x[i + 9], 5, 568446438)
    d = md5gg(d, a, b, c, x[i + 14], 9, -1019803690)
    c = md5gg(c, d, a, b, x[i + 3], 14, -187363961)
    b = md5gg(b, c, d, a, x[i + 8], 20, 1163531501)
    a = md5gg(a, b, c, d, x[i + 13], 5, -1444681467)
    d = md5gg(d, a, b, c, x[i + 2], 9, -51403784)
    c = md5gg(c, d, a, b, x[i + 7], 14, 1735328473)
    b = md5gg(b, c, d, a, x[i + 12], 20, -1926607734)

    a = md5hh(a, b, c, d, x[i + 5], 4, -378558)
    d = md5hh(d, a, b, c, x[i + 8], 11, -2022574463)
    c = md5hh(c, d, a, b, x[i + 11], 16, 1839030562)
    b = md5hh(b, c, d, a, x[i + 14], 23, -35309556)
    a = md5hh(a, b, c, d, x[i + 1], 4, -1530992060)
    d = md5hh(d, a, b, c, x[i + 4], 11, 1272893353)
    c = md5hh(c, d, a, b, x[i + 7], 16, -155497632)
    b = md5hh(b, c, d, a, x[i + 10], 23, -1094730640)
    a = md5hh(a, b, c, d, x[i + 13], 4, 681279174)
    d = md5hh(d, a, b, c, x[i], 11, -358537222)
    c = md5hh(c, d, a, b, x[i + 3], 16, -722521979)
    b = md5hh(b, c, d, a, x[i + 6], 23, 76029189)
    a = md5hh(a, b, c, d, x[i + 9], 4, -640364487)
    d = md5hh(d, a, b, c, x[i + 12], 11, -421815835)
    c = md5hh(c, d, a, b, x[i + 15], 16, 530742520)
    b = md5hh(b, c, d, a, x[i + 2], 23, -995338651)

    a = md5ii(a, b, c, d, x[i], 6, -198630844)
    d = md5ii(d, a, b, c, x[i + 7], 10, 1126891415)
    c = md5ii(c, d, a, b, x[i + 14], 15, -1416354905)
    b = md5ii(b, c, d, a, x[i + 5], 21, -57434055)
    a = md5ii(a, b, c, d, x[i + 12], 6, 1700485571)
    d = md5ii(d, a, b, c, x[i + 3], 10, -1894986606)
    c = md5ii(c, d, a, b, x[i + 10], 15, -1051523)
    b = md5ii(b, c, d, a, x[i + 1], 21, -2054922799)
    a = md5ii(a, b, c, d, x[i + 8], 6, 1873313359)
    d = md5ii(d, a, b, c, x[i + 15], 10, -30611744)
    c = md5ii(c, d, a, b, x[i + 6], 15, -1560198380)
    b = md5ii(b, c, d, a, x[i + 13], 21, 1309151649)
    a = md5ii(a, b, c, d, x[i + 4], 6, -145523070)
    d = md5ii(d, a, b, c, x[i + 11], 10, -1120210379)
    c = md5ii(c, d, a, b, x[i + 2], 15, 718787259)
    b = md5ii(b, c, d, a, x[i + 9], 21, -343485551)

    a = safeAdd(a, olda)
    b = safeAdd(b, oldb)
    c = safeAdd(c, oldc)
    d = safeAdd(d, oldd)
  }
  return [a, b, c, d]
}

/**
 * Convert an array of little-endian words to a string
 *
 * @param {Array<number>} input MD5 Array
 * @returns {string} MD5 string
 */
function binl2rstr(input) {
  var i
  var output = ''
  var length32 = input.length * 32
  for (i = 0; i < length32; i += 8) {
    output += String.fromCharCode((input[i >> 5] >>> i % 32) & 0xff)
  }
  return output
}

/**
 * Convert a raw string to an array of little-endian words
 * Characters >255 have their high-byte silently ignored.
 *
 * @param {string} input Raw input string
 * @returns {Array<number>} Array of little-endian words
 */
function rstr2binl(input) {
  var i
  var output = []
  output[(input.length >> 2) - 1] = undefined
  for (i = 0; i < output.length; i += 1) {
    output[i] = 0
  }
  var length8 = input.length * 8
  for (i = 0; i < length8; i += 8) {
    output[i >> 5] |= (input.charCodeAt(i / 8) & 0xff) << i % 32
  }
  return output
}

/**
 * Calculate the MD5 of a raw string
 *
 * @param {string} s Input string
 * @returns {string} Raw MD5 string
 */
function rstrMD5(s) {
  return binl2rstr(binlMD5(rstr2binl(s), s.length * 8))
}

/**
 * Calculates the HMAC-MD5 of a key and some data (raw strings)
 *
 * @param {string} key HMAC key
 * @param {string} data Raw input string
 * @returns {string} Raw MD5 string
 */
function rstrHMACMD5(key, data) {
  var i
  var bkey = rstr2binl(key)
  var ipad = []
  var opad = []
  var hash
  ipad[15] = opad[15] = undefined
  if (bkey.length > 16) {
    bkey = binlMD5(bkey, key.length * 8)
  }
  for (i = 0; i < 16; i += 1) {
    ipad[i] = bkey[i] ^ 0x36363636
    opad[i] = bkey[i] ^ 0x5c5c5c5c
  }
  hash = binlMD5(ipad.concat(rstr2binl(data)), 512 + data.length * 8)
  return binl2rstr(binlMD5(opad.concat(hash), 512 + 128))
}

/**
 * Convert a raw string to a hex string
 *
 * @param {string} input Raw input string
 * @returns {string} Hex encoded string
 */
function rstr2hex(input) {
  var hexTab = '0123456789abcdef'
  var output = ''
  var x
  var i
  for (i = 0; i < input.length; i += 1) {
    x = input.charCodeAt(i)
    output += hexTab.charAt((x >>> 4) & 0x0f) + hexTab.charAt(x & 0x0f)
  }
  return output
}

/**
 * Encode a string as UTF-8
 *
 * @param {string} input Input string
 * @returns {string} UTF8 string
 */
function str2rstrUTF8(input) {
  return unescape(encodeURIComponent(input))
}

/**
 * Encodes input string as raw MD5 string
 *
 * @param {string} s Input string
 * @returns {string} Raw MD5 string
 */
function rawMD5(s) {
  return rstrMD5(str2rstrUTF8(s))
}
/**
 * Encodes input string as Hex encoded string
 *
 * @param {string} s Input string
 * @returns {string} Hex encoded string
 */
function hexMD5(s) {
  return rstr2hex(rawMD5(s))
}
/**
 * Calculates the raw HMAC-MD5 for the given key and data
 *
 * @param {string} k HMAC key
 * @param {string} d Input string
 * @returns {string} Raw MD5 string
 */
function rawHMACMD5(k, d) {
  return rstrHMACMD5(str2rstrUTF8(k), str2rstrUTF8(d))
}
/**
 * Calculates the Hex encoded HMAC-MD5 for the given key and data
 *
 * @param {string} k HMAC key
 * @param {string} d Input string
 * @returns {string} Raw MD5 string
 */
function hexHMACMD5(k, d) {
  return rstr2hex(rawHMACMD5(k, d))
}

/**
 * Calculates MD5 value for a given string.
 * If a key is provided, calculates the HMAC-MD5 value.
 * Returns a Hex encoded string unless the raw argument is given.
 *
 * @param {string} string Input string
 * @param {string} [key] HMAC key
 * @param {boolean} [raw] Raw output switch
 * @returns {string} MD5 output
 */
function md5Hex(str) { return md5(str); }
function md5(string, key, raw) {
  if (!key) {
    if (!raw) {
      return hexMD5(string)
    }
    return rawMD5(string)
  }
  if (!raw) {
    return hexHMACMD5(key, string)
  }
  return rawHMACMD5(key, string)
}



/**
 * Arena Live — Data Worker (Cloudflare Worker, site-adjacent)
 * ==========================================================
 * Single source of football data for the whole ecosystem (site, app,
 * SEO pages). Fetches from FotMob's unofficial /api/data endpoints with
 * a 3-step resolution chain, caches in KV with state-aware TTLs, and
 * serves MINIMAL JSON so the site worker stays light on CPU.
 *
 * Deploy (dashboard, no CLI):
 *   1. CF dashboard → Workers & Pages → Create Worker → paste this file.
 *   2. Settings → Variables and Secrets → add (type = Secret):
 *        DATA_TOKEN  — a long random string (the site/app must send it
 *                      as header "x-data-token").
 *   3. Storage & Databases → KV → Create namespace → bind as FB_DATA.
 *   4. Optional: add a Custom Domain (e.g. data.arenalive.ir).
 *   5. On the SITE project, add env vars:
 *        DATA_WORKER_URL   = https://<this-worker>.<subdomain>.workers.dev
 *        DATA_WORKER_TOKEN = same DATA_TOKEN
 *
 * Endpoints (all require header "x-data-token: <DATA_TOKEN>"):
 *   GET /matches?date=YYYYMMDD      → day feed (fixtures+scores), tracked comps
 *   GET /standings?comp=<primaryId> → table / groups / knockout bracket
 *   GET /match/<id>                 → full match detail (stats, lineup, events, h2h)
 *   GET /competitions               → tracked competitions list
 *   GET /health                     → no token (uptime check only)
 *
 * KV keys:
 *   day:YYYYMMDD          day feed          (TTL 24h; stale-fallback 4 days)
 *   standings:<compId>    standings         (TTL 6h;  stale-fallback 14 days)
 *   match:<id>            match detail      (TTL by state; FT = 1 year)
 *   meta:<key>            last-fetch bookkeeping
 *
 * Cache behavior per match state (match:<id>):
 *   not started, no lineup   → 30 min   (waiting for lineups / odds settle)
 *   not started, lineup out  → 6 h
 *   live                     → 60 s
 *   finished (FT)            → 1 year   (final data never changes)
 *   cancelled/postponed      → 6 h
 */

// ---------------- tracked competitions (mirrors site client.ts) -------------
const TRACKED_COMPS = [
  { id: 47,   name: "Premier League",        country: "England",       format: "league" },
  { id: 87,   name: "LaLiga",                country: "Spain",         format: "league" },
  { id: 55,   name: "Serie A",               country: "Italy",         format: "league" },
  { id: 54,   name: "Bundesliga",            country: "Germany",       format: "league" },
  { id: 53,   name: "Ligue 1",               country: "France",        format: "league" },
  { id: 61,   name: "Liga Portugal",         country: "Portugal",      format: "league" },
  { id: 57,   name: "Eredivisie",            country: "Netherlands",   format: "league" },
  { id: 71,   name: "Süper Lig",             country: "Türkiye",       format: "league" },
  { id: 40,   name: "Pro League",            country: "Belgium",       format: "league" },
  { id: 64,   name: "Scottish Premiership",  country: "Scotland",      format: "league" },
  { id: 268,  name: "Brasileirão",           country: "Brazil",        format: "league" },
  { id: 112,  name: "Liga Profesional",     country: "Argentina",     format: "league" },
  { id: 536,  name: "Saudi Pro League",      country: "Saudi Arabia",  format: "league" },
  // Women's football
  { id: 9375, name: "Women's Champions League", country: "Europe",     format: "league" },
  { id: 10651,name: "Copa de la Reina (W)",  country: "Spain",         format: "knockout" },
  { id: 9500, name: "WE League",             country: "Japan",         format: "league" },
  // Youth football
  { id: 306,  name: "World Cup U17",         country: "International", format: "groups+ko" },
  { id: 42,   name: "Champions League",      country: "Europe",        format: "league" },
  { id: 73,   name: "Europa League",         country: "Europe",        format: "league" },
  { id: 10216,name: "Conference League",     country: "Europe",        format: "league" },
  { id: 78,   name: "FIFA Club World Cup",   country: "World",         format: "groups+ko" },
  { id: 44,   name: "Copa América",          country: "International", format: "groups+ko" },
  { id: 130,  name: "MLS",                   country: "USA",           format: "groups+ko" },
  { id: 9806, name: "UEFA Nations League",   country: "International", format: "groups+ko", tier: "A" },
  { id: 9807, name: "UEFA Nations League",   country: "International", format: "groups+ko", tier: "B" },
  { id: 9808, name: "UEFA Nations League",   country: "International", format: "groups+ko", tier: "C" },
  { id: 9809, name: "UEFA Nations League",   country: "International", format: "groups+ko", tier: "D" },
  { id: 77,   name: "World Cup",             country: "International", format: "groups+ko" },
  { id: 132,  name: "FA Cup",                country: "England",       format: "knockout" },
  { id: 133,  name: "EFL Cup",               country: "England",       format: "knockout" },
  { id: 247,  name: "Community Shield",      country: "England",       format: "knockout" },
  { id: 138,  name: "Copa del Rey",          country: "Spain",         format: "knockout" },
  { id: 139,  name: "Supercopa de España",   country: "Spain",         format: "knockout" },
  { id: 141,  name: "Coppa Italia",          country: "Italy",         format: "knockout" },
  { id: 222,  name: "Supercoppa",            country: "Italy",         format: "knockout" },
  { id: 209,  name: "DFB Pokal",             country: "Germany",       format: "knockout" },
  { id: 134,  name: "Coupe de France",       country: "France",        format: "knockout" },
  { id: 235,  name: "KNVB Cup",              country: "Netherlands",   format: "knockout" },
  { id: 114,  name: "International Friendlies", country: "International", format: "knockout" },
];
const TRACKED_BY_ID = new Map(TRACKED_COMPS.map((c) => [c.id, c]));

const PRIORITY = [
  47, 87, 55, 54, 53, 61, 57, 42, 73, 10216, 78, 114, 9806, 9807, 9808, 9809, 44, 77,
  306, 9375, // youth WC + women's UCL right after the majors
  130, 536, 268, 112, 230, 71, 40, 64,
  132, 133, 247, 138, 139, 141, 222, 209, 134, 235,
  10651, 9500,
];
function priorityOf(id) { const i = PRIORITY.indexOf(id); return i === -1 ? 999 : i; }
function displayName(comp) { return comp.tier ? `${comp.name} ${comp.tier}` : comp.name; }

const FOTMOB_BASE = "https://www.fotmob.com/api/data";
const IMG_BASE = "https://images.fotmob.com/image_resources/logo";
const BROWSER_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Accept": "application/json, text/plain, */*",
  "Accept-Language": "en-US,en;q=0.9",
  "Referer": "https://www.fotmob.com/",
  "sec-fetch-dest": "empty",
  "sec-fetch-mode": "cors",
  "sec-fetch-site": "same-origin",
};

// ---------------- helpers ----------------
function json(obj, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      ...extraHeaders,
    },
  });
}
function cors(req) {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET,OPTIONS",
      "Access-Control-Allow-Headers": "x-data-token",
    },
  });
}
function authorized(request, env) {
  return env.DATA_TOKEN && request.headers.get("x-data-token") === env.DATA_TOKEN;
}

// FotMob resolution chain: proxy → direct → r.jina.ai (same as site client).
// PROXY_URL is optional; if set it must accept the same path+query.
// ---------------- FotMob x-mas signing (Nov 2026 anti-bot) ----------------
// FotMob now requires a signed `x-mas` header on /api/data/*. Signing material
// (foo build hash, secret, fotmob-client suffix, extra body fields like buildTime)
// is extracted LIVE from the _app-*.js bundle, cached per-isolate + in KV, with a
// last-known fallback. Chain per request: proxy (if set) -> direct signed -> jina.
const FM_HOME = "https://www.fotmob.com";
let FM_MATERIAL = null;

async function fmExtractMaterial(env) {
  try {
    const kv = await env.FB_DATA.get("meta:fotmob-material", "json");
    if (kv && kv.foo && kv.secret) return kv;
  } catch (e) {}
  const html = await (await fetch(FM_HOME + "/", { headers: { "User-Agent": BROWSER_HEADERS["User-Agent"] } })).text();
  const appMatch = html.match(/src="((?:https?:\/\/[^"]*)?\/_next\/static\/chunks\/pages\/_app-[^"]+\.js)"/);
  if (!appMatch) throw new Error("fotmob: no _app chunk");
  const appUrl = appMatch[1].startsWith("http") ? appMatch[1] : FM_HOME + appMatch[1];
  const js = await (await fetch(appUrl, { headers: { "User-Agent": "Mozilla/5.0" } })).text();
  const fooM = js.match(/foo:"(production:[0-9a-f]+)"/);
  if (!fooM) throw new Error("fotmob: no foo in bundle");
  const fooStart = fooM.index;
  const bodyM = js.slice(Math.max(0, fooStart - 200), fooStart + 400).match(/\{url:[\w$]+,code:[^,]+,((?:[\w$]+:"[^"]*",?)+)\}/);
  const extra = bodyM ? Object.fromEntries([...bodyM[1].matchAll(/([\w$]+):"([^"]*)"/g)].filter((kv) => kv[1] !== "foo").map((kv) => [kv[1], kv[2]])) : {};
  let secret = null;
  const inline = js.slice(fooM.index + fooM[0].length, fooM.index + fooM[0].length + 600).match(/\$\{JSON\.stringify\([\w$]+\)\}((?:[^`\\$]|\\.)+)`/);
  if (inline) secret = inline[1];
  if (!secret) {
    const secRe = /[A-Za-z_$][\w$]*=`((?:[^`\\]|\\.){100,})`/g;
    const ms = [...js.slice(Math.max(0, fooStart - 10000), fooStart).matchAll(secRe)];
    if (ms.length) secret = ms[ms.length - 1][1];
  }
  if (!secret) throw new Error("fotmob: no secret in bundle");
  secret = secret.replace(/\\`/g, "`").replace(/\\\\/g, "\\");
  const clientM = js.slice(Math.max(0, fooStart - 3000), fooStart).match(/\["fotmob-client"\]=\([\w$]+=[\w$]+\(\),[\w$]+\(`\$\{[\w$]+\}([^`$]+)`\)\)/);
  const mat = { foo: fooM[1], secret, extra, clientSuffix: clientM ? clientM[1] : null, ts: Date.now() };
  try { await env.FB_DATA.put("meta:fotmob-material", JSON.stringify(mat)); } catch (e) {}
  return mat;
}

async function fmHeaders(path, env) {
  const signPath = "/api/data" + path;
  let mat = FM_MATERIAL;
  if (!mat || Date.now() - (mat.ts || 0) > 6 * 3600 * 1000) {
    try {
      mat = await fmExtractMaterial(env);
    } catch (e) {
      if (!FM_MATERIAL) throw e;
      mat = FM_MATERIAL; // reuse last-known material
    }
    FM_MATERIAL = mat;
  }
  const body = Object.assign({ url: signPath, code: Date.now(), foo: mat.foo }, mat.extra || {});
  const signature = md5Hex(JSON.stringify(body) + mat.secret).toUpperCase();
  const h = Object.assign({}, BROWSER_HEADERS, {
    "Content-Type": "application/json",
    "x-mas": btoa(JSON.stringify({ body: body, signature: signature })),
  });
  if (mat.clientSuffix) {
    const day = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    h["fotmob-client"] = md5Hex(day + mat.clientSuffix).toUpperCase();
  }
  return h;
}

async function fetchFotMob(path, env) {
  const attempts = [];
  if (env.FOTMOB_PROXY_URL) {
    attempts.push(() => fetch(`${env.FOTMOB_PROXY_URL.replace(/\/$/, "")}${path}`, { headers: { Accept: "application/json" } }));
  }
  attempts.push(async () => fetch(`${FOTMOB_BASE}${path}`, { headers: await fmHeaders(path, env) }));
  attempts.push(() => fetch(`https://r.jina.ai/${FOTMOB_BASE}${path}`, { headers: { "User-Agent": "Mozilla/5.0" } }));

  let lastError = new Error("FotMob request failed.");
  for (let i = 0; i < attempts.length; i++) {
    try {
      const res = await attempts[i]();
      if (!res.ok) { lastError = new Error(`FotMob ${res.status}`); continue; }
      const text = await res.text();
      const start = text.indexOf("{");
      if (start === -1) { lastError = new Error("FotMob non-JSON response"); continue; }
      return JSON.parse(text.slice(start));
    } catch (err) { lastError = err; }
  }
  throw lastError;
}

// ---------------- KV cache with stale-fallback ----------------
async function withCache(env, key, ttlSeconds, staleMaxSeconds, fetcher) {
  const cached = await env.FB_DATA.get(key, "json");
  const meta = await env.FB_DATA.get(`meta:${key}`, "json");
  const fetchedAt = meta?.ts ? new Date(meta.ts).getTime() : 0;
  if (cached && Date.now() - fetchedAt < ttlSeconds * 1000) {
    return { data: cached, stale: false, fromCache: true };
  }
  try {
    const data = await fetcher();
    await env.FB_DATA.put(key, JSON.stringify(data));
    await env.FB_DATA.put(`meta:${key}`, JSON.stringify({ ts: new Date().toISOString() }));
    return { data, stale: false, fromCache: false };
  } catch (err) {
    if (cached && Date.now() - fetchedAt < staleMaxSeconds * 1000) {
      return { data: cached, stale: true, fromCache: true };
    }
    throw err;
  }
}

// ---------------- day feed ----------------
function matchState(m) {
  if (m.status.finished) return "post";
  if (m.status.started) return "in";
  return "pre";
}
function statusTextOf(m) {
  if (m.status.cancelled) return "PST";
  if (m.status.finished) return "FT";
  if (m.status.started) return "LIVE";
  return "NS";
}

function buildDayFeed(dayKeys, env) {
  return async () => {
    const feeds = await Promise.all(dayKeys.map((d) => fetchFotMob(`/matches?date=${d}`, env)));
    const byComp = new Map();
    for (const feed of feeds) {
      for (const lg of feed.leagues ?? []) {
        const comp = TRACKED_BY_ID.get(lg.primaryId);
        if (!comp) continue;
        const existing = byComp.get(lg.primaryId) ?? {
          primaryId: lg.primaryId,
          leagueId: lg.id,
          name: displayName(comp),
          country: comp.country,
          format: comp.format,
          matches: [],
        };
        for (const m of lg.matches ?? []) {
          existing.matches.push({
            id: m.id,
            utcTime: m.status.utcTime,
            home: { id: m.home.id, name: m.home.longName || m.home.name, shortName: m.home.shortName || m.home.name, score: m.home.score ?? null },
            away: { id: m.away.id, name: m.away.longName || m.away.name, shortName: m.away.shortName || m.away.name, score: m.away.score ?? null },
            state: matchState(m),
            statusText: statusTextOf(m),
          });
        }
        byComp.set(lg.primaryId, existing);
      }
    }
    const comps = [...byComp.values()];
    for (const c of comps) {
      const seen = new Set();
      c.matches = c.matches.filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)));
      c.matches.sort((a, b) => new Date(a.utcTime) - new Date(b.utcTime));
    }
    comps.sort((a, b) => {
      const aLive = a.matches.some((m) => m.state === "in") ? 0 : 1;
      const bLive = b.matches.some((m) => m.state === "in") ? 0 : 1;
      if (aLive !== bLive) return aLive - bLive;
      return priorityOf(a.primaryId) - priorityOf(b.primaryId);
    });
    return { comps };
  };
}

// ---------------- match detail (trimmed) ----------------
// Keeps: general, result, events, stats, lineup, infoBox, h2h, teams.
// Drops: nav, UI nodes, shotmap, momentum, player stats, seo, buzz…
function trimMatchDetails(raw) {
  const g = raw.general ?? {};
  const header = raw.header ?? {};
  const content = raw.content ?? {};
  const facts = content.matchFacts ?? {};
  const home = g.homeTeam ?? {};
  const away = g.awayTeam ?? {};

  // stats: only Periods.All — sections nest their rows, so flatten them.
  const allStats = content.stats?.Periods?.All?.stats ?? null;
  function flattenStats(sections) {
    const rows = [];
    const push = (it) => {
      if (!it || !Array.isArray(it.stats)) return;
      const vals = it.stats;
      // a leaf row has scalar values; a nested section has objects
      if (vals.every((v) => v === null || typeof v !== "object")) {
        rows.push({ title: it.title, home: vals[0] ?? null, away: vals[1] ?? null });
      } else {
        for (const sub of vals) push(sub);
      }
    };
    for (const sec of sections ?? []) {
      if (sec?.title && Array.isArray(sec.stats) && sec.stats.every((s) => typeof s === "object" && s !== null)) {
        for (const it of sec.stats) push(it);
      } else push(sec);
    }
    // dedupe by title (Top stats repeats some rows)
    const seen = new Set();
    return rows.filter((r) => (r.title && !seen.has(r.title) ? (seen.add(r.title), true) : false));
  }
  const statRows = allStats ? flattenStats(allStats) : null;

  // events: chronological list (goals, cards, subs)
  // NOTE: header.events is an OBJECT ({ongoing, events, eventTypes}) while
  // content.matchFacts.events is the same wrapper — never assume an array.
  const asArray = (v) => (Array.isArray(v) ? v : Array.isArray(v?.events) ? v.events : []);
  const factsEvents = asArray(facts.events);
  const headerEvents = asArray(header.events).map((e) => ({
    type: e.type, time: e.timeStr ?? e.time?.short ?? null, player: e.player?.name ?? null,
    homeScore: e.homeScore ?? null, awayScore: e.awayScore ?? null, isHome: e.isHome,
    playerOut: e.playerOut?.name ?? null,
  }));
  const events = factsEvents.length ? factsEvents.map((e) => ({
    type: e.type,
    time: e.time?.short || e.timeStr || null,
    player: e.player?.name ?? null,
    homeScore: e.homeScore ?? null,
    awayScore: e.awayScore ?? null,
    isHome: e.isHome,
    playerOut: e.playerOut?.name ?? null,
  })) : headerEvents;

  // lineups: starters + subs with pitch coordinates
  const mapLineup = (t) => t ? ({
    id: t.id, name: t.name, formation: t.formation ?? null,
    coach: t.coach?.name ?? null,
    starters: (t.starters ?? []).map((p) => ({
      id: p.id, name: p.name, lastName: p.lastName ?? null, shirt: p.shirtNumber ?? null,
      pos: p.usualPlayingPositionId ?? null,
      x: p.verticalLayout?.x ?? null, y: p.verticalLayout?.y ?? null,
      rating: p.performance?.rating ?? null,
    })),
    subs: (t.subs ?? []).slice(0, 15).map((p) => ({
      id: p.id, name: p.name, lastName: p.lastName ?? null, shirt: p.shirtNumber ?? null, pos: p.usualPlayingPositionId ?? null,
    })),
  }) : null;
  const lineups = content.lineup ? {
    available: true,
    home: mapLineup(content.lineup.homeTeam),
    away: mapLineup(content.lineup.awayTeam),
  } : { available: false };

  // h2h (trimmed) — key is `h2h` under content (not matchFacts);
  // shape: { summary: [homeWins, draws, awayWins], matches: [...] }
  const h2hRaw = content.h2h ?? facts.h2H ?? null;
  const h2h = h2hRaw ? {
    summary: Array.isArray(h2hRaw.summary) ? { homeWins: h2hRaw.summary[0], draws: h2hRaw.summary[1], awayWins: h2hRaw.summary[2] } : null,
    matches: (h2hRaw.matches ?? []).slice(0, 12).map((m) => ({
      utcTime: m.time?.utcTime ?? m.status?.utcTime ?? null,
      league: m.league?.name ?? null,
      home: m.home?.name ?? null,
      away: m.away?.name ?? null,
      homeId: m.home?.id ?? null,
      awayId: m.away?.id ?? null,
      score: m.status?.scoreStr ?? null,
    })),
  } : null;

  // infoBox: Stadium / Referee / Attendance are objects with `.text` (referee) or `.name` (stadium)
  const infoBox = facts.infoBox ?? {};
  const stadium = infoBox.Stadium ?? null;
  const refereeObj = infoBox.Referee ?? null;
  const headerHome = header.teams?.find((t) => t.side === "home" || t.id === home.id) ?? null;
  const headerAway = header.teams?.find((t) => t.side === "away" || t.id === away.id) ?? null;

  const finished = header.status?.finished ?? g.finished ?? false;
  const cancelled = header.status?.cancelled ?? false;
  const started = header.status?.started ?? g.started ?? false;
  const hasLineups = lineups.available;

  // TTL by state
  let ttl;
  if (cancelled) ttl = 6 * 3600;
  else if (finished) ttl = 365 * 24 * 3600;      // FT — final, cache ~forever
  else if (started) ttl = 60;                    // live
  else if (hasLineups) ttl = 6 * 3600;           // lineup announced
  else ttl = 30 * 60;                            // pre-match, no lineup yet

  return {
    id: Number(g.matchId),
    utcTime: g.matchTimeUTC ?? null,
    league: { id: g.leagueId ?? null, name: g.leagueName ?? null, round: g.matchRound ?? null, countryCode: g.parentCountryCode ?? null },
    home: { id: home.id, name: home.fullName || home.name, shortName: home.shortName ?? home.name, score: headerHome?.score ?? null },
    away: { id: away.id, name: away.fullName || away.name, shortName: away.shortName ?? away.name, score: headerAway?.score ?? null },
    state: finished ? "post" : started ? "in" : "pre",
    statusText: header.status?.scoreStr ?? (finished ? "FT" : started ? "LIVE" : "NS"),
    referee: refereeObj?.text ?? null,
    venue: stadium ? { name: stadium.name ?? null, city: stadium.city ?? null, country: stadium.country ?? null, capacity: stadium.capacity ?? null, surface: stadium.surface ?? null } : null,
    attendance: infoBox.Attendance?.text ?? infoBox.Attendance ?? null,
    stats: statRows ? { xg: statRows.find(s => /xG/i.test(s.title)) ?? null, rows: statRows } : null,
    events,
    lineups,
    h2h,
    _ttl: ttl,
    _fetchedAt: new Date().toISOString(),
  };
}

// ---------------- standings (minimal) ----------------
function trimStandings(compId, raw) {
  const comp = TRACKED_BY_ID.get(compId);
  const tdata = raw.table?.[0]?.data;
  const mapRow = (r, i) => ({
    pos: r.idx ?? i + 1,
    id: r.id, name: r.name, shortName: r.shortName || r.name,
    played: r.played ?? 0, wins: r.wins ?? 0, draws: r.draws ?? 0, losses: r.losses ?? 0,
    gd: r.goalConDiff != null ? (r.goalConDiff > 0 ? `+${r.goalConDiff}` : String(r.goalConDiff)) : "0",
    pts: r.pts ?? 0,
    color: r.qualColor ?? null,
  });
  const groups = [];
  if (tdata?.tables?.length) {
    for (const g of tdata.tables) {
      const rows = (g.table?.all ?? []).map(mapRow);
      if (rows.length) groups.push({ group: g.leagueName ?? null, rows });
    }
  } else if (tdata?.table?.all?.length) {
    groups.push({ group: null, rows: tdata.table.all.map(mapRow) });
  }
  // playoff bracket (kept minimal — ids/names/scores only)
  const playoff = (raw.playoff?.rounds ?? []).map((r) => ({
    stage: r.stage,
    pairings: (r.matchups ?? []).map((mu) => {
      const m = mu.matches?.[0];
      return {
        home: mu.homeTeam ?? m?.home?.name ?? null, homeId: mu.homeTeamId ?? m?.home?.id ?? null,
        away: mu.awayTeam ?? m?.away?.name ?? null, awayId: mu.awayTeamId ?? m?.away?.id ?? null,
        matchId: m?.matchId ?? null, utcTime: m?.status?.utcTime ?? null,
        status: !m ? "—" : m.status.cancelled ? "PST" : m.status.finished ? "FT" : m.status.started ? "LIVE" : "NS",
      };
    }),
  }));
  return {
    compId,
    name: displayName(comp),
    format: comp.format,
    groups,
    playoff,
    _fetchedAt: new Date().toISOString(),
  };
}

// ---------------- fetch handler ----------------
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "OPTIONS") return cors(request);
    if (path === "/health") return json({ ok: true, worker: "arena-data", ts: new Date().toISOString() });

    if (!authorized(request, env)) return json({ error: "unauthorized" }, 401);
    if (!env.FB_DATA) return json({ error: "KV namespace FB_DATA not bound" }, 500);

    try {
      // GET /matches?date=YYYYMMDD[&live=1]
      if (path === "/matches" && request.method === "GET") {
        const date = url.searchParams.get("date") ?? new Date().toISOString().slice(0, 10).replaceAll("-", "");
        if (!/^\d{8}$/.test(date)) return json({ error: "bad_date" }, 400);
        const live = url.searchParams.get("live") === "1";
        const base = new Date(`${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}T00:00:00Z`).getTime();
        const dayKeys = [-1, 0, 1].map((o) => new Date(base + o * 86400000).toISOString().slice(0, 10).replaceAll("-", ""));
        // live=1 → short TTL so scores stay current (the app/site polls this)
        const key = live ? `day:${date}:live` : `day:${date}`;
        const ttl = live ? 120 : 24 * 3600;
        const staleMax = live ? 86400 : 4 * 86400;
        const { data, stale, fromCache } = await withCache(env, key, ttl, staleMax, buildDayFeed(dayKeys, env));
        return json({ ...data, stale, cached: fromCache });
      }

      // GET /standings?comp=47
      if (path === "/standings" && request.method === "GET") {
        const compId = Number(url.searchParams.get("comp"));
        if (!TRACKED_BY_ID.has(compId)) return json({ error: "comp_not_tracked" }, 400);
        const key = `standings:${compId}`;
        const { data, stale } = await withCache(env, key, 6 * 3600, 14 * 86400, async () => {
          const raw = await fetchFotMob(`/leagues?id=${compId}`, env);
          const trimmed = trimStandings(compId, raw);
          if (!trimmed.groups.length && !trimmed.playoff.length) throw new Error("no standings data");
          return trimmed;
        });
        return json({ ...data, stale });
      }

      // GET /match/<id>
      const mm = path.match(/^\/match\/(\d+)$/);
      if (mm && request.method === "GET") {
        const mid = mm[1];
        const key = `match:${mid}`;
        // ?fresh=1 bypasses the KV read (used when a caller knows the match has
        // ended but the cached copy still says pre/live).
        const forceFresh = url.searchParams.get("fresh") === "1";
        const meta = forceFresh ? null : await env.FB_DATA.get(`meta:${key}`, "json");
        const cached = await env.FB_DATA.get(key, "json");
        // TTL was computed at fetch time from match state (stored in _ttl)
        const fresh = cached && meta?.ts && Date.now() - new Date(meta.ts).getTime() < (cached._ttl ?? 1800) * 1000;
        if (fresh) return json({ ...cached, cached: true });
        try {
          const raw = await fetchFotMob(`/matchDetails?matchId=${mid}`, env);
          const trimmed = trimMatchDetails(raw);
          await env.FB_DATA.put(key, JSON.stringify(trimmed));
          await env.FB_DATA.put(`meta:${key}`, JSON.stringify({ ts: new Date().toISOString() }));
          return json({ ...trimmed, cached: false });
        } catch (err) {
          if (cached) return json({ ...cached, stale: true }); // stale-fallback
          return json({ error: "upstream_failed" }, 502);
        }
      }

      // GET /find?date=YYYY-MM-DD&home=&away= | &q= — fuzzy team-name lookup
      // from the day feed, for auto-mapping site matches to FotMob match ids.
      if (path === "/find" && request.method === "GET") {
        const date = url.searchParams.get("date") ?? new Date().toISOString().slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ error: "bad_date" }, 400);
        const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
        const home = (url.searchParams.get("home") ?? "").trim().toLowerCase();
        const away = (url.searchParams.get("away") ?? "").trim().toLowerCase();
        if (!home && !away && !q) return json({ error: "missing_query" }, 400);
const norm = (str) => { const d = str.normalize("NFKD"); let out = ""; for (const ch of d) { const c = ch.codePointAt(0); if (c < 128) out += ch; } return out.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(" ").filter(Boolean).join(" "); };
        const dayKeys = [-1, 0, 1].map((o) => new Date(new Date(date + "T00:00:00Z").getTime() + o * 86400000).toISOString().slice(0, 10).replaceAll("-", ""));
        const { data } = await withCache(env, `day:${date.replaceAll("-", "")}`, 24 * 3600, 4 * 86400, buildDayFeed(dayKeys, env));
        const candidates = [];
        for (const c of data.comps ?? []) {
          for (const m of c.matches ?? []) {
            const hn = norm(m.home.name), an = norm(m.away.name);
            let score = 0;
            if (home && away) {
              const nh = norm(home), na = norm(away);
              if (hn === nh && an === na) score = 3;
              else if (hn.includes(nh) && an.includes(na)) score = 2;
              // swapped order (feed home/away can differ from ours)
              else if (hn === na && an === nh) score = 2.5;
              // one side exact, other side partial
              else if (hn === nh && an.includes(na)) score = 1.5;
              else if (hn === na && an.includes(nh)) score = 1.5;
              else if (an === na && hn.includes(nh)) score = 1.5;
              else if (an === nh && hn.includes(na)) score = 1.5;
            } else {
              const needle = norm(q || home || away);
              if (hn.includes(needle) || an.includes(needle)) score = 1;
            }
            if (score > 0) candidates.push({ matchId: m.id, utcTime: m.utcTime, league: c.name, home: m.home.name, away: m.away.name, state: m.state, score });
          }
        }
        candidates.sort((a, b) => b.score - a.score || new Date(a.utcTime) - new Date(b.utcTime));
        return json({ results: candidates.slice(0, 10) });
      }

      // GET /competitions
      if (path === "/competitions") {
        return json({ comps: TRACKED_COMPS.map((c) => ({ ...c, priority: priorityOf(c.id) })) });
      }

      return json({ error: "not_found" }, 404);
    } catch (err) {
      return json({ error: "internal", detail: String(err?.message || err).slice(0, 120) }, 500);
    }
  },
};
