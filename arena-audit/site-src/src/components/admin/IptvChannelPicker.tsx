"use client";

import { useState } from "react";
import { Card, Button } from "@/components/ui/Primitives";

/**
 * Admin helper for IPTV sources. IPTV masters regenerate channel links, so a
 * copied single-channel URL dies fast. Instead the admin saves a reference:
 *
 *     <playlist-url> | <channel name>
 *
 * The site re-reads the playlist at playback time and plays whatever URL the
 * channel currently has (see lib/utils/iptvPlaylist.ts). This card lets the
 * admin search the playlist and builds that reference string for them.
 */
export function IptvChannelPicker({
  onPick,
  labels,
}: {
  /** Fired with the finished "<playlist> | <channel>" reference. */
  onPick: (ref: string) => void;
  /** Which fields this picker can fill (buttons). */
  labels: { label: string; set: () => void }[];
}) {
  const [playlist, setPlaylist] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<string[] | null>(null);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function search() {
    if (!/^https?:\/\//i.test(playlist.trim())) {
      setError("Enter the full playlist URL (http:// or https://).");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/iptv-channels?playlist=${encodeURIComponent(playlist.trim())}&q=${encodeURIComponent(query.trim())}`
      );
      const text = await res.text();
      let body: { channels?: string[]; error?: string };
      try {
        body = JSON.parse(text);
      } catch {
        throw new Error(`Server error ${res.status}: ${text.slice(0, 120)}`);
      }
      if (!res.ok) throw new Error(body.error ?? "Playlist search failed.");
      setResults(body.channels ?? []);
      setSelected("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Playlist search failed.");
    } finally {
      setBusy(false);
    }
  }

  const ref = playlist.trim() && selected ? `${playlist.trim()} | ${selected}` : "";

  return (
    <Card className="space-y-3">
      <div>
        <p className="text-sm font-medium text-mist-100">IPTV channel picker</p>
        <p className="text-xs text-mist-700">
          IPTV channel links expire — so don&apos;t paste a channel link. Paste your <b>playlist</b> URL
          and pick the channel; the site fetches the current link each time it plays.
        </p>
      </div>

      <input
        placeholder="Playlist URL — https://ilook.epg.one/XXXX/2"
        value={playlist}
        onChange={(e) => setPlaylist(e.target.value)}
        className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
      />

      <div className="flex gap-2">
        <input
          placeholder="Channel name contains… (e.g. Sky Sports Football)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              search();
            }
          }}
          className="flex-1 rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
        />
        <Button variant="outline" onClick={search} disabled={busy}>
          {busy ? "Searching…" : "Search channels"}
        </Button>
      </div>

      {error && <p className="text-xs text-signal-red">{error}</p>}

      {results && (
        results.length === 0 ? (
          <p className="text-xs text-mist-700">No channel matched — try a shorter search term.</p>
        ) : (
          <select
            size={Math.min(results.length, 8)}
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
            className="w-full rounded-lg border border-void-700 bg-void-900 px-2 py-1 text-sm text-mist-100"
          >
            {results.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        )
      )}

      {ref && (
        <div className="space-y-2">
          <p className="text-xs text-mist-500">
            Will save: <code className="text-mist-300">{ref}</code>
          </p>
          <div className="flex flex-wrap gap-2">
            {labels.map((l) => (
              <Button
                key={l.label}
                variant="outline"
                onClick={() => {
                  onPick(ref);
                  l.set();
                }}
              >
                Use for {l.label}
              </Button>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
