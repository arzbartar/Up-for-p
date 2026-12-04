"use client";

import { useEffect, useState } from "react";
import { ShieldAlert } from "lucide-react";
import { EmbedPlayer } from "./EmbedPlayer";
import { HlsPlayer } from "./HlsPlayer";
import { ChannelsHlsPlayer } from "./ChannelsHlsPlayer";

type Source = { kind: "hls" | "embed"; value: string };

/**
 * Viewers never need to know whether a given source is a direct .m3u8
 * stream or a third-party embed iframe — that's purely an admin/technical
 * detail. So every configured source gets flattened into one ordered list
 * and labeled generically: Main, Backup 1, Backup 2, etc. HLS sources (if
 * any) go first since they're our own player with no third-party
 * iframe/ads, then embed sources in the order the admin filled the fields.
 *
 * None of these add load to our server: embed iframes load directly from
 * their own host, and HLS streams play straight from the source in the
 * viewer's browser (no server-side proxy — see HlsPlayer). Matches use
 * (optionally) one HLS URL plus up to three embeds; Channels are HLS-only,
 * with up to three HLS URLs (main + two backups) and no embeds at all.
 *
 * Iran mirror: some global stream hosts are blocked or throttled inside
 * Iran. When the admin filled the "For Iran" fields, a separate
 * «مخصوص ایران» button appears under the player and switches to that
 * dedicated embed/HLS pair (it replaces the normal source list while
 * active — the mirrors are meant as a standalone fallback, not a mix).
 */
export function StreamPlayer({
  embedCode,
  embedCodeBackup,
  embedCodeBackup2,
  hlsUrl,
  hlsUrlBackup,
  hlsUrlBackup2,
  embedIran,
  hlsUrlIran,
  hlsUrlIranBackup,
  hlsUrlIranBackup2,
  player = "modern",
  onActiveEmbedChange,
}: {
  embedCode?: string | null;
  embedCodeBackup?: string | null;
  embedCodeBackup2?: string | null;
  hlsUrl?: string | null;
  hlsUrlBackup?: string | null;
  hlsUrlBackup2?: string | null;
  embedIran?: string | null;
  hlsUrlIran?: string | null;
  hlsUrlIranBackup?: string | null;
  hlsUrlIranBackup2?: string | null;
  /** "legacy" = the original simple player (native controls) — used on /channels
   * because some special channel links only load with the early build. */
  player?: "modern" | "legacy";
  /** Reports the embed code + slot index (0=main,1=backup1,2=backup2 — null for HLS/iran) of the active source (for the under-player copy box). */
  onActiveEmbedChange?: (code: string | null, slot: number | null) => void;
}) {
  const sources: Source[] = [
    ...(hlsUrl ? [{ kind: "hls" as const, value: hlsUrl }] : []),
    ...(hlsUrlBackup ? [{ kind: "hls" as const, value: hlsUrlBackup }] : []),
    ...(hlsUrlBackup2 ? [{ kind: "hls" as const, value: hlsUrlBackup2 }] : []),
    ...(embedCode ? [{ kind: "embed" as const, value: embedCode }] : []),
    ...(embedCodeBackup ? [{ kind: "embed" as const, value: embedCodeBackup }] : []),
    ...(embedCodeBackup2 ? [{ kind: "embed" as const, value: embedCodeBackup2 }] : []),
  ];

  // Iran mirror list: HLS sources first (same reasoning as the main list),
  // then the dedicated embed — each gets its own «ایران» button.
  const iranSources: Source[] = [
    ...(hlsUrlIran ? [{ kind: "hls" as const, value: hlsUrlIran }] : []),
    ...(hlsUrlIranBackup ? [{ kind: "hls" as const, value: hlsUrlIranBackup }] : []),
    ...(hlsUrlIranBackup2 ? [{ kind: "hls" as const, value: hlsUrlIranBackup2 }] : []),
    ...(embedIran ? [{ kind: "embed" as const, value: embedIran }] : []),
  ];
  const hasIran = iranSources.length > 0;

  const [activeIndex, setActiveIndex] = useState(0);
  const [iranIndex, setIranIndex] = useState<number | null>(null);

  const active =
    iranIndex !== null && iranSources[iranIndex]
      ? iranSources[iranIndex]
      : sources[activeIndex];
  const activeEmbed = active && active.kind === "embed" ? active.value : null;
  // Embed slots are always the last 3 entries of `sources` in build order.
  const embedSlots = sources.filter((x) => x.kind === "embed");
  const activeSlot =
    active && active.kind === "embed" ? embedSlots.indexOf(active) : null;

  useEffect(() => {
    onActiveEmbedChange?.(activeEmbed ?? null, activeSlot);
  }, [activeEmbed]);

  if (!active) {
    return (
      <div className="flex aspect-video items-center justify-center rounded-xl2 border border-dashed border-void-700 bg-void-900/60">
        <p className="text-sm text-mist-700">No stream set for this match yet.</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {active.kind === "hls" ? (
        player === "legacy" ? (
          <ChannelsHlsPlayer key={active.value} src={active.value} />
        ) : (
          <HlsPlayer key={active.value} src={active.value} />
        )
      ) : (
        <EmbedPlayer key={active.value} embedCode={active.value} />
      )}

      <div className="flex flex-wrap items-center gap-2">
        {sources.length > 1 &&
          sources.map((s, i) => (
            <button
              key={i}
              onClick={() => {
                setIranIndex(null);
                setActiveIndex(i);
              }}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                iranIndex === null && i === activeIndex
                  ? "border-ion-500/50 bg-ion-500/10 text-ion-500"
                  : "border-void-700 text-mist-300 hover:bg-void-800"
              }`}
            >
              {i === 0 ? "Main" : `Backup ${i}`}
            </button>
          ))}

        {iranSources.map((s, i) => (
          <button
            key={`iran-${i}`}
            onClick={() => setIranIndex((v) => (v === i ? null : i))}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              iranIndex === i
                ? "border-signal-green/50 bg-signal-green/10 text-signal-green"
                : "border-void-700 text-mist-300 hover:bg-void-800"
            }`}
            dir="rtl"
          >
            {i === 0 ? "Persian-1" : `Persian-${i + 1}`}
          </button>
        ))}
      </div>

      <div className="flex items-start gap-2 rounded-lg border border-signal-amber/30 bg-signal-amber/10 px-3 py-2.5">
        <ShieldAlert size={16} className="mt-0.5 shrink-0 text-signal-amber" />
        <p className="text-xs font-medium leading-relaxed text-signal-amber">
          Use a browser with a built-in ad blocker — like Brave — for the smoothest, safest viewing experience.
        </p>
      </div>
    </div>
  );
}
