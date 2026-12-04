"use client";

import { useEffect, useRef, useState } from "react";
import type Hls from "hls.js";
import { Settings, RotateCw } from "lucide-react";

interface QualityLevel {
  index: number;
  height: number | null;
  bitrate: number;
}

/**
 * Plays an .m3u8 URL. https sources load straight from the source server;
 * http:// sources (blocked by browsers on an https page) arrive here
 * already rewritten to our signed /api/stream proxy by the API — see
 * src/lib/utils/streamProxy.ts. Set STREAM_PROXY_ALL=true to also proxy
 * https sources that lack CORS headers.
 *
 * Recovery is layered, cheapest first, because free/IPTV-style restream
 * sources are routinely flaky in ways well-behaved CDNs aren't:
 *  1. hls.js's own in-place recovery (startLoad / recoverMediaError) for
 *     ordinary network blips and decode errors.
 *  2. If that doesn't actually restore progress — confirmed via a stall
 *     watchdog on real playback time, not just "no error was thrown" —
 *     a full teardown and rebuild of the whole Hls instance. In-place
 *     recovery can leave the browser's decode pipeline only partially
 *     working (buffer shows data, nothing actually decodes); a full
 *     rebuild is the equivalent of a page refresh without one.
 *  3. A live sliding-window source moves on while we're stalled, so every
 *     resume (in-place or full rebuild) checks the drift to the live edge
 *     and seeks there first — resuming from a stale position that the
 *     playlist no longer serves just stalls again immediately.
 *  4. After a capped number of rebuilds in a short window, stop retrying
 *     automatically and let the viewer retry by hand instead of looping
 *     forever on a genuinely dead source.
 */
export function ChannelsHlsPlayer({ src: rawSrc }: { src: string }) {
  // Aparatchii (hls2.xyz): fresh wmsAuthSign token from the browser before
  // playback + refresh every 24 min (token expires after 30).
  const [src, setSrc] = useState(rawSrc);
  useEffect(() => {
    if (!rawSrc.includes("hls2.xyz") && !rawSrc.includes("aparatchii.com")) {
      setSrc(rawSrc);
      return;
    }
    let cancelled = false;
    const resolve = async () => {
      try {
        // Upstream token.php has no CORS for foreign origins — resolve
        // through our own proxy endpoint instead of hitting it directly.
        const res = await fetch("/api/aparatchi-token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: rawSrc }),
        });
        if (res.ok) {
          const j = (await res.json()) as { url?: string };
          if (!cancelled && j.url) setSrc(j.url.replace(/ /g, "%20"));
        }
      } catch { /* keep raw */ }
    };
    resolve();
    const t = setInterval(resolve, 24 * 60 * 1000);
    return () => { cancelled = true; clearInterval(t); };
  }, [rawSrc]);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mpegtsPlayerRef = useRef<any>(null);

  const [error, setError] = useState<string | null>(null);
  const [buffering, setBuffering] = useState(false);
  const [levels, setLevels] = useState<QualityLevel[]>([]);
  const [currentLevel, setCurrentLevel] = useState(-1); // -1 = auto (ABR)
  const [menuOpen, setMenuOpen] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    setError(null);
    setBuffering(false);
    setLevels([]);
    setCurrentLevel(-1);
    setMenuOpen(false);

    let cancelled = false;
    let mediaRecoverAttempted = false;
    let resetAttempts = 0;
    const MAX_RESETS = 6;
    let lastProgressAt = Date.now();
    let watchdog: ReturnType<typeof setInterval> | null = null;
    // A viewer pressing pause is not a stall — the watchdog must not tear
    // the player down because of it.
    let userPaused = false;
    // Only jump to the live edge after an actual recovery, never during
    // normal playback (a seek flushes the picture to black until the next
    // keyframe, which on TV restreams can be several seconds away).
    let needsResync = false;

    const onWaiting = () => setBuffering(true);
    const onPlaying = () => {
      setBuffering(false);
      lastProgressAt = Date.now();
    };
    const onTimeUpdate = () => {
      lastProgressAt = Date.now();
    };
    // recoverMediaError() (and resuming after a network stall) is not
    // instant — it swaps in a new MediaSource behind the scenes, so calling
    // video.play() immediately after triggering it fails silently because
    // the element isn't ready yet. canplay is the browser's own signal that
    // playback is actually possible again.
    const onCanPlay = () => {
      if (video.paused && !userPaused) video.play().catch(() => {});
    };
    const onPause = () => {
      if (!video.seeking && video.readyState >= 3) userPaused = true;
    };
    const onPlay = () => {
      userPaused = false;
      lastProgressAt = Date.now();
    };

    video.addEventListener("waiting", onWaiting);
    video.addEventListener("playing", onPlaying);
    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("canplay", onCanPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("play", onPlay);

    function cleanupListeners() {
      video!.removeEventListener("waiting", onWaiting);
      video!.removeEventListener("playing", onPlaying);
      video!.removeEventListener("timeupdate", onTimeUpdate);
      video!.removeEventListener("canplay", onCanPlay);
      video!.removeEventListener("pause", onPause);
      video!.removeEventListener("play", onPlay);
    }

    // Safari (desktop + iOS) plays HLS natively via the <video> tag with no
    // library needed — and actively conflicts with hls.js if both attach.
    // No ABR level list to expose here; the OS player handles quality itself.
    //
    // Desktop Chrome/Edge now ALSO report native HLS support, but their
    // built-in player has none of the recovery below and stalls badly on
    // flaky restreams — so on desktop Chromium we always use hls.js. Native
    // is kept only where it's proven to work well: phones, smart TVs and
    // desktop Safari.
    const ua = navigator.userAgent;
    const isMobileOrTV = /Android|iPhone|iPad|iPod|SmartTV|Tizen|Web0S|TV/i.test(ua);
    const isDesktopSafari = /Safari/i.test(ua) && !/Chrome|Chromium|Edg|OPR/i.test(ua);
    const preferNative =
      !!video.canPlayType("application/vnd.apple.mpegurl") && (isMobileOrTV || isDesktopSafari);

    if (preferNative) {
      video.src = src;
      return cleanupListeners;
    }

    // Raw MPEG-TS live streams (Xtream/IPTV panels without an HLS endpoint):
    // hls.js cannot read them. Use mpegts.js (lazy-loaded) with latency
    // chasing so the live buffer doesn't grow unbounded.
    const isRawTs = !/\.m3u8($|\?)/i.test(src);
    if (isRawTs) {
      import("mpegts.js")
        .then((m) => {
          if (cancelled) return;
          const Mpegts = m.default;
          if (!Mpegts.getFeatureList().mseLivePlayback) {
            setError("This browser can't play raw TS streams.");
            return;
          }
          // IPTV panels cut raw-TS connections every ~20-40s (connection
          // limits / anti-reconnect). IPTV apps survive by silently
          // reconnecting — mirror that: recreate the player with growing
          // backoff, reset the counter whenever media flows again.
          let tsRetries = 0;
          const startPlayer = () => {
            if (cancelled) return;
            const pl = Mpegts.createPlayer(
              { type: "mpegts", isLive: true, url: src },
              { enableStashBuffer: false, liveBufferLatencyChasing: true }
            );
            mpegtsPlayerRef.current = pl;
            pl.attachMediaElement(video!);
            pl.load();
            pl.on(Mpegts.Events.ERROR, () => {
              if (cancelled) return;
              if (tsRetries >= 10) {
                setError("Couldn't load this stream — it may be offline, or blocking playback from this site.");
                return;
              }
              tsRetries++;
              setTimeout(() => {
                if (cancelled) return;
                try {
                  pl.destroy();
                } catch {
                  /* already gone */
                }
                startPlayer();
              }, 1500 + tsRetries * 500);
            });
            pl.on(Mpegts.Events.MEDIA_INFO, () => {
              tsRetries = 0;
            });
          };
          startPlayer();
        })
        .catch(() => setError("mpegts.js failed to load"));
      return () => {
        cancelled = true;
        cleanupListeners();
        try {
          mpegtsPlayerRef.current?.pause();
          mpegtsPlayerRef.current?.unload();
          mpegtsPlayerRef.current?.detachMediaElement();
          mpegtsPlayerRef.current?.destroy();
        } catch {
          /* already gone */
        }
        mpegtsPlayerRef.current = null;
      };
    }

    import("hls.js").then(({ default: HlsLib }) => {
      if (cancelled) return;
      if (!HlsLib.isSupported()) {
        // Last resort: try the browser's own HLS support, if any.
        if (video!.canPlayType("application/vnd.apple.mpegurl")) {
          video!.src = src;
        } else {
          setError("This browser can't play this stream format.");
        }
        return;
      }

      function resyncToLiveIfStale() {
        const hls = hlsRef.current;
        if (!hls) return;
        const liveEdge = hls.liveSyncPosition;
        // A live sliding-window source keeps moving — a large gap between
        // where we are and where the playlist currently is means the old
        // position isn't servable anymore, so jump to what's actually
        // there instead of waiting for data that will never arrive.
        if (liveEdge != null && Number.isFinite(liveEdge) && liveEdge - video!.currentTime > 5) {
          video!.currentTime = liveEdge;
        }
        video!.play().catch(() => {});
      }

      function teardown() {
        hlsRef.current?.destroy();
        hlsRef.current = null;
      }

      function hardReset() {
        if (cancelled) return;
        resetAttempts++;
        if (resetAttempts > MAX_RESETS) {
          teardown();
          setError("Couldn't load this stream — it may be offline, or blocking playback from this site.");
          return;
        }
        teardown();
        needsResync = true;
        setTimeout(() => {
          if (!cancelled) createHls();
        }, 500);
      }

      function createHls() {
        const instance = new HlsLib({
          enableWorker: true,
          // Slow/flaky IPTV-style sources need more patience than hls.js's
          // defaults, which are tuned for well-behaved CDNs — a couple of
          // slow fragment loads shouldn't be treated as fatal.
          fragLoadingMaxRetry: 8,
          fragLoadingRetryDelay: 1000,
          fragLoadingMaxRetryTimeout: 20000,
          manifestLoadingMaxRetry: 4,
          levelLoadingMaxRetry: 6,
          // Live re-encoded restreams routinely cut segments at irregular,
          // non-uniform durations. Desktop browsers' Media Source
          // Extensions are stricter about small timestamp gaps between
          // segments than hardware decoders are, and will stall instead of
          // bridging them at hls.js's tiny 0.1s default — widen that.
          maxBufferHole: 1.5,
          nudgeMaxRetry: 10,
          appendErrorMaxRetry: 10,
          // Stay a bit further from the live edge so jitter doesn't drain
          // the buffer, and catch up by playing slightly faster instead of
          // seeking (seeks = black frames until the next keyframe).
          liveSyncDurationCount: 4,
          liveMaxLatencyDurationCount: 12,
          maxLiveSyncPlaybackRate: 1.1,
          backBufferLength: 30,
          stretchShortVideoTrack: true,
          forceKeyFrameOnDiscontinuity: true,
        });
        hlsRef.current = instance;
        mediaRecoverAttempted = false;
        lastProgressAt = Date.now();

        instance.on(HlsLib.Events.MANIFEST_PARSED, (_e, data) => {
          // Handy when a stream plays on phones but not desktop: ac-3/ec-3
          // audio or hvc1/hev1 (HEVC) video can't be decoded by desktop
          // Chrome/Firefox through MSE.
          console.info("[hls] codecs", data.levels.map((l) => [l.videoCodec, l.audioCodec]));
          if (data.levels && data.levels.length > 1) {
            setLevels(
              data.levels.map((l, i) => ({ index: i, height: l.height ?? null, bitrate: l.bitrate }))
            );
          }
        });

        instance.on(HlsLib.Events.LEVEL_SWITCHED, (_e, data) => {
          setCurrentLevel(instance.autoLevelEnabled ? -1 : data.level);
        });

        instance.on(HlsLib.Events.FRAG_BUFFERED, () => {
          mediaRecoverAttempted = false;
          lastProgressAt = Date.now();
          if (needsResync) {
            needsResync = false;
            resyncToLiveIfStale();
          }
        });

        instance.on(HlsLib.Events.ERROR, (_event, data) => {
          if (data.fatal) console.warn("[hls] fatal", data.type, data.details);
          if (!data.fatal) return;
          needsResync = true;

          switch (data.type) {
            case HlsLib.ErrorTypes.NETWORK_ERROR:
              instance.startLoad();
              break;
            case HlsLib.ErrorTypes.MEDIA_ERROR:
              if (!mediaRecoverAttempted) {
                mediaRecoverAttempted = true;
                instance.recoverMediaError();
              } else {
                hardReset();
              }
              break;
            default:
              hardReset();
              break;
          }
        });

        instance.loadSource(src);
        instance.attachMedia(video!);
      }

      createHls();

      // Watchdog: hls.js reporting "no error" doesn't guarantee playback is
      // actually progressing — in-place recovery can leave the decode
      // pipeline only partially working (buffer has data, readyState never
      // climbs past HAVE_METADATA). If real playback time hasn't advanced
      // in a while, treat that as a stall requiring a full rebuild, same as
      // a fatal error would.
      watchdog = setInterval(() => {
        if (cancelled) return;
        if (userPaused) {
          lastProgressAt = Date.now();
          return;
        }
        const stalledFor = Date.now() - lastProgressAt;
        if (stalledFor > 12000) {
          lastProgressAt = Date.now();
          hardReset();
        } else {
          // Sustained health forgives past incidents — only rapid, repeated
          // failures should burn through the retry cap.
          resetAttempts = 0;
        }
      }, 4000);
    });

    return () => {
      cancelled = true;
      if (watchdog) clearInterval(watchdog);
      hlsRef.current?.destroy();
      hlsRef.current = null;
      cleanupListeners();
    };
  }, [src, retryKey]);

  function selectLevel(index: number) {
    const hls = hlsRef.current;
    if (!hls) return;
    hls.currentLevel = index;
    setCurrentLevel(index);
    setMenuOpen(false);
  }

  function retry() {
    setError(null);
    setRetryKey((k) => k + 1);
  }

  return (
    <div className="group relative aspect-video w-full overflow-hidden rounded-xl2 bg-void-950">
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <video ref={videoRef} controls playsInline className="h-full w-full" />

      {levels.length > 1 && !error && (
        <div className="absolute right-2 top-2">
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="flex items-center gap-1 rounded-md bg-void-950/80 px-2 py-1 text-xs text-mist-100 hover:bg-void-900"
          >
            <Settings size={13} />
            {currentLevel === -1 ? "Auto" : levels.find((l) => l.index === currentLevel)?.height ? `${levels.find((l) => l.index === currentLevel)?.height}p` : "—"}
          </button>
          {menuOpen && (
            <div className="absolute right-0 mt-1 min-w-[100px] overflow-hidden rounded-lg border border-void-700 bg-void-900 shadow-lg">
              <button
                onClick={() => selectLevel(-1)}
                className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-void-800 ${currentLevel === -1 ? "text-ion-500" : "text-mist-300"}`}
              >
                Auto
              </button>
              {[...levels]
                .sort((a, b) => (b.height ?? b.bitrate) - (a.height ?? a.bitrate))
                .map((l) => (
                  <button
                    key={l.index}
                    onClick={() => selectLevel(l.index)}
                    className={`block w-full px-3 py-1.5 text-left text-xs hover:bg-void-800 ${currentLevel === l.index ? "text-ion-500" : "text-mist-300"}`}
                  >
                    {l.height ? `${l.height}p` : `${Math.round(l.bitrate / 1000)} kbps`}
                  </button>
                ))}
            </div>
          )}
        </div>
      )}

      {buffering && !error && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-mist-700 border-t-ion-500" />
        </div>
      )}

      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-void-950/90 p-4 text-center">
          <p className="text-sm text-mist-300">{error}</p>
          <button
            onClick={retry}
            className="flex items-center gap-1.5 rounded-lg border border-void-700 px-3 py-1.5 text-xs text-mist-300 hover:bg-void-800"
          >
            <RotateCw size={13} /> Try again
          </button>
        </div>
      )}
    </div>
  );
}
