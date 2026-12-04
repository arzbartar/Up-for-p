import "server-only";
import { normalizeXtreamHls } from "@/lib/utils/streamProxy";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Master playlist for a MATCH's app quality variants
 * (arena_live_match_qualities — see add-match-qualities.sql).
 *
 * GET /api/master-match/<matchId>.m3u8 → plain HLS master:
 *   #EXT-X-STREAM-INF:BANDWIDTH=...,NAME="1080p"
 *   <upstream URL>
 *
 * SIMPLE DESIGN (user decision): variants point DIRECTLY at the upstream
 * URLs — the player fetches them itself, exactly like any IPTV player does
 * (VLC/MPV/ExoPlayer). No proxy hop, no relay, no 502s. Protection lives on
 * the master itself: it's only served to signed-in sessions (token in ?t=),
 * so upstream URLs never appear publicly — a signed-in app user seeing its
 * own playback URL is normal player behavior, same as any IPTV app.
 */

function bandwidthForLabel(label: string): number {
  const m = label.match(/(\d{3,4})/);
  const h = m ? parseInt(m[1], 10) : 480;
  return Math.max(250_000, h * 1000 * 4);
}

function resolutionForLabel(label: string): string | null {
  if (/2160|4k/i.test(label)) return "3840x2160";
  if (/1080|fhd/i.test(label)) return "1920x1080";
  if (/720|hd\b/i.test(label)) return "1280x720";
  if (/480|sd/i.test(label)) return "854x480";
  if (/360/i.test(label)) return "640x360";
  if (/baixa|low|mobile/i.test(label)) return "512x288";
  return null;
}

export async function buildMatchMasterPlaylist(
  matchId: string,
  _origin: string
): Promise<{ playlist: string | null; error: string | null }> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return { playlist: null, error: "Not configured." };

  const { data, error } = await supabase
    .from("arena_live_match_qualities")
    .select("label, url, sort_order")
    .eq("match_id", matchId)
    .order("sort_order", { ascending: true });

  if (error) return { playlist: null, error: "Lookup failed." };
  const rows = (data ?? []) as { label: string; url: string; sort_order: number }[];
  if (!rows.length) return { playlist: null, error: "No qualities configured for this match." };

  const lines: string[] = ["#EXTM3U", "#EXT-X-VERSION:3"];
  for (const row of rows) {
    // normalizeXtreamHls converts raw Xtream links (host/u/p/1234) to the
    // HLS /live/u/p/1234.m3u8 form — direct for the player, no proxy.
    const url = normalizeXtreamHls(row.url);
    const attrs = [
      `BANDWIDTH=${bandwidthForLabel(row.label)}`,
      resolutionForLabel(row.label) ? `RESOLUTION=${resolutionForLabel(row.label)}` : null,
      `NAME="${row.label.replace(/"/g, "'")}"`,
    ].filter(Boolean);
    lines.push(`#EXT-X-STREAM-INF:${attrs.join(",")}`);
    lines.push(url);
  }
  return { playlist: lines.join("\n") + "\n", error: null };
}
