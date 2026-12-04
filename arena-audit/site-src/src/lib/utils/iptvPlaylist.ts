import "server-only";

/**
 * IPTV playlist resolver.
 *
 * Many IPTV subscriptions expose a master M3U playlist whose CHANNEL links
 * are short-lived (tokens regenerate on every playlist fetch), so a copied
 * single-channel URL dies within hours while the playlist itself keeps
 * working forever. Instead of storing dead links, the admin stores:
 *
 *     <playlist-url> | <channel-name>
 *
 * (pipe separator). At playback time we fetch the master playlist, find the
 * FIRST entry whose display name matches the channel name (case/accent
 * insensitive), and hand its CURRENT stream URL to the player. The lookup
 * result is cached briefly in-process so a live match page polling several
 * times a minute doesn't re-download a multi-MB playlist on every request.
 *
 * The playlist URL part can itself be a Xtream "get.php" link — anything
 * that answers with #EXTM3U works.
 */

export interface ResolvedChannel {
  url: string | null;
  matchedName: string | null;
  error: string | null;
}

interface CacheEntry {
  entries: { name: string; url: string }[];
  fetchedAt: number;
}

// Master playlists are large (the user's has 120k+ entries) and slow; cache
// parsed entries for a few minutes. Works per-isolate; a cold isolate just
// re-fetches once.
const cache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 3 * 60 * 1000;
const FETCH_TIMEOUT_MS = 20_000;
// Safety valve: stop collecting entries after this many (protects the
// Worker CPU/memory budget on enormous playlists).
const MAX_ENTRIES = 30_000;

function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "") // strip accents
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, " ")
    .trim();
}

async function fetchPlaylistEntries(playlistUrl: string): Promise<{ name: string; url: string }[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(playlistUrl, {
      signal: controller.signal,
      headers: {
        // IPTV servers usually expect an IPTV-flavoured client, not a browser.
        "User-Agent": process.env.STREAM_PROXY_UA || "VLC/3.0.20 LibVLC/3.0.20",
        Accept: "*/*",
      },
    });
  } catch {
    throw new Error("Playlist unreachable.");
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new Error(`Playlist error ${res.status}.`);
  const text = await res.text();
  if (!text.trimStart().startsWith("#EXTM3U")) throw new Error("Not a valid playlist.");

  const entries: { name: string; url: string }[] = [];
  const lines = text.split(/\r?\n/);
  let pendingName: string | null = null;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith("#EXTINF")) {
      // "#EXTINF:-1 tvg-... ,Channel Name" — the name is after the LAST comma.
      const comma = trimmed.lastIndexOf(",");
      pendingName = comma >= 0 ? trimmed.slice(comma + 1).trim() : null;
    } else if (!trimmed.startsWith("#")) {
      if (pendingName) {
        entries.push({ name: pendingName, url: trimmed });
        if (entries.length >= MAX_ENTRIES) break;
      }
      pendingName = null;
    }
  }
  return entries;
}

async function getEntries(playlistUrl: string): Promise<{ name: string; url: string }[]> {
  const cached = cache.get(playlistUrl);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) return cached.entries;
  const entries = await fetchPlaylistEntries(playlistUrl);
  cache.set(playlistUrl, { entries, fetchedAt: Date.now() });
  // Keep the map from growing without bound across many playlists.
  if (cache.size > 20) {
    const oldest = [...cache.entries()].sort((a, b) => a[1].fetchedAt - b[1].fetchedAt)[0];
    if (oldest) cache.delete(oldest[0]);
  }
  return entries;
}

/**
 * Input format: "<playlist-url> | <channel name>". Anything without the
 * pipe is not a playlist reference — return null so the caller treats it
 * as a plain stream URL.
 */
export function parsePlaylistRef(raw: string): { playlistUrl: string; channel: string } | null {
  const idx = raw.indexOf("|");
  if (idx === -1) return null;
  const playlistUrl = raw.slice(0, idx).trim();
  const channel = raw.slice(idx + 1).trim();
  if (!/^https?:\/\//i.test(playlistUrl) || !channel) return null;
  return { playlistUrl, channel };
}

export async function resolvePlaylistChannel(raw: string): Promise<ResolvedChannel> {
  const ref = parsePlaylistRef(raw);
  if (!ref) return { url: null, matchedName: null, error: null };

  try {
    const entries = await getEntries(ref.playlistUrl);
    const wanted = normalizeName(ref.channel);
    // 1) exact normalized match, 2) startsWith, 3) substring — in that order.
    const norm = entries.map((e) => ({ ...e, n: normalizeName(e.name) }));
    let hit = norm.find((e) => e.n === wanted);
    if (!hit) hit = norm.find((e) => e.n.startsWith(wanted));
    if (!hit) hit = norm.find((e) => e.n.includes(wanted));
    if (!hit) {
      return { url: null, matchedName: null, error: `Channel "${ref.channel}" not found in playlist.` };
    }
    return { url: hit.url, matchedName: hit.name, error: null };
  } catch (err) {
    return {
      url: null,
      matchedName: null,
      error: err instanceof Error ? err.message : "Playlist lookup failed.",
    };
  }
}

/**
 * Admin helper: return channel names matching `query` (max `limit`) without
 * ever handing the whole playlist to the client.
 */
export async function listPlaylistChannels(
  playlistUrl: string,
  query: string,
  limit = 50
): Promise<{ channels: string[]; error: string | null }> {
  try {
    const entries = await getEntries(playlistUrl);
    if (!query) {
      return { channels: entries.slice(0, limit).map((e) => e.name), error: null };
    }
    const wanted = normalizeName(query);
    const out: string[] = [];
    for (const e of entries) {
      if (normalizeName(e.name).includes(wanted)) {
        out.push(e.name);
        if (out.length >= limit) break;
      }
    }
    return { channels: out, error: null };
  } catch (err) {
    return { channels: [], error: err instanceof Error ? err.message : "Playlist lookup failed." };
  }
}
