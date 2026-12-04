"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type Hls from "hls.js";
import { Settings, RotateCw, Subtitles, AudioLines, ChevronDown, Check, Maximize, Minimize, Play, Pause, Volume1, Volume2, VolumeX, PictureInPicture2 } from "lucide-react";
import { useSettings } from "@/lib/settings/SettingsContext";

interface QualityLevel {
  index: number;
  height: number | null;
  bitrate: number;
}

/**
 * One selectable subtitle/caption option. Two sources feed this list:
 *  - "hls":    WebVTT subtitle renditions declared in the master playlist
 *              (#EXT-X-MEDIA:TYPE=SUBTITLES), switched via hls.subtitleTrack
 *  - "native": tracks the browser exposes on video.textTracks: in native
 *              HLS mode (Safari/iOS/Android/TV) that's every subtitle
 *              rendition; in hls.js mode it's only in-band CEA-608/708
 *              closed captions (hls.js's own renditions are skipped there
 *              to avoid listing them twice)
 */
interface SubtitleOption {
  key: string; // "hls:<id>" | "native:<index>"
  label: string;
  lang: string | null;
}

interface AudioOption {
  id: number;
  label: string;
  lang: string | null;
}

type MenuName = "quality" | "subs" | "audio";

const SUB_PREF_KEY = "arena.subtitleLang"; // "" = off
const AUDIO_PREF_KEY = "arena.audioLang";

function readPref(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writePref(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* private mode etc. */
  }
}

function langName(code: string | null | undefined): string | null {
  if (!code) return null;
  try {
    const dn = new Intl.DisplayNames(["en"], { type: "language" });
    return dn.of(code) ?? code;
  } catch {
    return code;
  }
}

function trackLabel(name: string | undefined, lang: string | undefined, fallback: string) {
  const n = name?.trim();
  if (n && !/^(subs?|subtitles?|audio|track)\s*\d*$/i.test(n)) return n;
  return langName(lang) ?? n ?? fallback;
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
export function HlsPlayer({ src: rawSrc }: { src: string }) {
  // Aparatchii (hls2.xyz) streams need a fresh wmsAuthSign token (30-min
  // Wowza signature, IP-bound to the viewer). Resolve it in the browser
  // before handing the URL to hls.js, and re-resolve every 24 minutes so
  // live TV never hits a token expiry mid-stream.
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
      } catch { /* keep raw; player error path handles retry */ }
    };
    resolve();
    const t = setInterval(resolve, 24 * 60 * 1000);
    return () => { cancelled = true; clearInterval(t); };
  }, [rawSrc]);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const { watermark } = useSettings();
  // "css" fullscreen = the container is pinned over the whole viewport via
  // fixed positioning — used when the real Fullscreen API is unavailable
  // (installed PWAs often refuse element fullscreen and only rotate/resize
  // the page, which broke the old expand button).
  const [fullscreenMode, setFullscreenMode] = useState<"off" | "api" | "css">("off");

  const [error, setError] = useState<string | null>(null);
  const [buffering, setBuffering] = useState(false);
  const [levels, setLevels] = useState<QualityLevel[]>([]);
  const [currentLevel, setCurrentLevel] = useState(-1); // -1 = auto (ABR)
  const [openMenu, setOpenMenu] = useState<MenuName | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  // Chrome/Safari block UNMUTED autoplay without a user gesture: play()
  // rejects with NotAllowedError, segments keep buffering and the timeline
  // keeps growing, but nothing ever plays. Detect that and show a tap-to-play
  // overlay; starting from a real click is also a valid gesture that lifts
  // the block.
  const [needsTap, setNeedsTap] = useState(false);

  const [subOptions, setSubOptions] = useState<SubtitleOption[]>([]);
  const [currentSub, setCurrentSub] = useState<string>("off");
  const [audioOptions, setAudioOptions] = useState<AudioOption[]>([]);
  const [currentAudio, setCurrentAudio] = useState<number>(-1);
  // Custom control bar state.
  const [isPlaying, setIsPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [controlsVisible, setControlsVisible] = useState(true);

  // Survive full hls.js rebuilds (hardReset) inside one session: a viewer's
  // manual quality pick shouldn't silently fall back to Auto after a stall.
  const preferredLevelRef = useRef<number>(-1);
  const userPausedRef = useRef<() => void>(() => {});
  const selectSubtitleRef = useRef<(key: string) => void>(() => {});

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    setError(null);
    setBuffering(false);
    setNeedsTap(false);
    setLevels([]);
    setCurrentLevel(-1);
    setOpenMenu(null);
    setSubOptions([]);
    setCurrentSub("off");
    setAudioOptions([]);
    setCurrentAudio(-1);

    let cancelled = false;
    let mediaRecoverAttempted = false;
    let resetAttempts = 0;
    const MAX_RESETS = 6;
    let lastProgressAt = Date.now();
    let watchdog: ReturnType<typeof setInterval> | null = null;
    // A viewer pressing pause is not a stall — the watchdog must not tear
    // the player down because of it.
    let userPaused = false;
    userPausedRef.current = () => { userPaused = false; };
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
    let gestureUnlocked = false;
    const attemptPlay = () => {
      if (!video.paused) return;
      video.play().then(
        () => {
          gestureUnlocked = true;
          setNeedsTap(false);
        },
        (err: unknown) => {
          // NotAllowedError = autoplay-with-sound blocked until the viewer
          // interacts. Anything else is a real failure, not a policy block.
          if ((err as { name?: string })?.name === "NotAllowedError" && !gestureUnlocked) {
            setNeedsTap(true);
          }
        }
      );
    };
    const onCanPlay = () => {
      if (video.paused && !userPaused) attemptPlay();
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

    // ---- Native text tracks (Safari/iOS/Android native HLS, and CEA-608
    // captions under hls.js). Tracks can arrive late (after metadata), so
    // the list is rebuilt on addtrack/removetrack/change.
    let nativeOnlyCaptions = false; // true once hls.js is in charge
    let hlsSubs: SubtitleOption[] = [];
    let currentHlsSub = -1;

    function nativeSubOptions(): SubtitleOption[] {
      const out: SubtitleOption[] = [];
      const tracks = video!.textTracks;
      for (let i = 0; i < tracks.length; i++) {
        const t = tracks[i];
        if (t.kind !== "subtitles" && t.kind !== "captions") continue;
        if (nativeOnlyCaptions && t.kind !== "captions") continue;
        // hls.js labels its CEA-608 tracks "English"/"CC1".. and marks them
        // as captions; anything else under hls.js is its own rendition.
        out.push({
          key: `native:${i}`,
          label: trackLabel(t.label, t.language, t.kind === "captions" ? `CC ${out.length + 1}` : `Subtitles ${out.length + 1}`) +
            (t.kind === "captions" && nativeOnlyCaptions ? " (CC)" : ""),
          lang: t.language || null,
        });
      }
      return out;
    }

    function currentNativeKey(): string | null {
      const tracks = video!.textTracks;
      for (let i = 0; i < tracks.length; i++) {
        const t = tracks[i];
        if ((t.kind === "subtitles" || t.kind === "captions") && t.mode === "showing") {
          if (nativeOnlyCaptions && t.kind !== "captions") continue;
          return `native:${i}`;
        }
      }
      return null;
    }

    function publishSubs() {
      const all = [...hlsSubs, ...nativeSubOptions()];
      setSubOptions(all);
      const nativeKey = currentNativeKey();
      setCurrentSub(currentHlsSub >= 0 ? `hls:${currentHlsSub}` : nativeKey ?? "off");
    }

    let autoSubApplied = false;
    function applyPreferredSubOnce() {
      if (autoSubApplied) return;
      const pref = readPref(SUB_PREF_KEY);
      if (!pref) return; // never auto-enable unless the viewer asked before
      const all = [...hlsSubs, ...nativeSubOptions()];
      const match = all.find((o) => o.lang && o.lang.toLowerCase().startsWith(pref.toLowerCase()));
      if (match) {
        autoSubApplied = true;
        selectSubtitleInternal(match.key, false);
      }
    }

    const onTracksChanged = () => {
      publishSubs();
      applyPreferredSubOnce();
    };
    video.textTracks.addEventListener("addtrack", onTracksChanged);
    video.textTracks.addEventListener("removetrack", onTracksChanged);
    video.textTracks.addEventListener("change", publishSubs);

    // Exposed to the menu via a ref (the effect owns all player state).
    function selectSubtitleInternal(key: string, remember: boolean) {
      const hls = hlsRef.current;
      const tracks = video!.textTracks;
      // Turn everything off first: native tracks + hls rendition.
      for (let i = 0; i < tracks.length; i++) {
        const t = tracks[i];
        if (t.kind === "subtitles" || t.kind === "captions") {
          if (!nativeOnlyCaptions || t.kind === "captions") t.mode = "disabled";
        }
      }
      if (hls) {
        hls.subtitleTrack = -1;
        hls.subtitleDisplay = false;
      }
      currentHlsSub = -1;

      let lang: string | null = null;
      if (key.startsWith("hls:") && hls) {
        const id = Number(key.slice(4));
        hls.subtitleDisplay = true;
        hls.subtitleTrack = id;
        currentHlsSub = id;
        lang = hlsSubs.find((o) => o.key === key)?.lang ?? null;
      } else if (key.startsWith("native:")) {
        const t = tracks[Number(key.slice(7))];
        if (t) {
          t.mode = "showing";
          lang = t.language || null;
        }
      }
      if (remember) writePref(SUB_PREF_KEY, key === "off" ? "" : (lang ?? ""));
      setCurrentSub(key);
    }
    selectSubtitleRef.current = (key: string) => selectSubtitleInternal(key, true);

    function cleanupListeners() {
      video!.textTracks.removeEventListener("addtrack", onTracksChanged);
      video!.textTracks.removeEventListener("removetrack", onTracksChanged);
      video!.textTracks.removeEventListener("change", publishSubs);
      video!.removeEventListener("waiting", onWaiting);
      video!.removeEventListener("playing", onPlaying);
      video!.removeEventListener("timeupdate", onTimeUpdate);
      video!.removeEventListener("canplay", onCanPlay);
      video!.removeEventListener("pause", onPause);
      video!.removeEventListener("play", onPlay);
    }

    // Safari (desktop + iOS) plays HLS natively via the <video> tag with no
    // library needed — and actively conflicts with hls.js if both attach.
    //
    // Desktop Chrome/Edge now ALSO report native HLS support, but their
    // built-in player has none of the recovery below and stalls badly on
    // flaky restreams — so on desktop Chromium we always use hls.js.
    //
    // Mobile: only iOS keeps native playback (Apple forbids MSE on iPhone —
    // hls.js can't run there at all). Android Chrome and other mobile
    // browsers have full MSE support, and the native player exposes neither
    // a quality list nor subtitle renditions to the page — the quality and
    // subtitle menus would silently disappear — so hls.js runs there too.
    const ua = navigator.userAgent;
    const isIOS =
      /iPhone|iPad|iPod/i.test(ua) ||
      // iPadOS 13+ masquerades as desktop Safari
      (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
    const isDesktopSafari = /Safari/i.test(ua) && !/Chrome|Chromium|Edg|OPR/i.test(ua);
    const hasMSE = typeof MediaSource !== "undefined";
    const preferNative =
      !!video.canPlayType("application/vnd.apple.mpegurl") &&
      (isIOS || isDesktopSafari || !hasMSE);

    if (preferNative) {
      video.src = src;
      const onMeta = () => onTracksChanged();
      video.addEventListener("loadedmetadata", onMeta);
      return () => {
        video.removeEventListener("loadedmetadata", onMeta);
        cleanupListeners();
      };
    }

    nativeOnlyCaptions = true;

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
        attemptPlay();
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
          // Slow IPTV sources (FHD ~9MB segments): start at the LOWEST
          // variant so playback begins immediately, then ABR ramps up as
          // the measured bandwidth allows. Starting at Auto's initial
          // estimate made the first buffer fill take a minute on slow
          // connections and tripped the stall watchdog.
          startLevel: 0,
          abrEwmaDefaultEstimate: 500_000,
          // Subtitles: render through the browser's own text-track engine
          // (styled by the OS / user's accessibility settings), and don't
          // switch any on by default; the viewer (or their saved language
          // preference) decides.
          renderTextTracksNatively: true,
          enableCEA708Captions: true,
        });
        hlsRef.current = instance;
        // Subtitles stay off until the viewer (or their saved preference)
        // picks one; otherwise hls.js would show DEFAULT=YES renditions.
        instance.subtitleDisplay = currentHlsSub >= 0;
        mediaRecoverAttempted = false;
        lastProgressAt = Date.now();

        instance.on(HlsLib.Events.MANIFEST_PARSED, (_e, data) => {
          // Handy when a stream plays on phones but not desktop: ac-3/ec-3
          // audio or hvc1/hev1 (HEVC) video can't be decoded by desktop
          // Chrome/Firefox through MSE. If NO level is decodable by this
          // browser, fail fast with a clear message instead of spinning
          // forever: segments download (buffer "loads") but nothing ever
          // decodes, which looks exactly like an endless buffering loop.
          const decodable = data.levels.filter((l) => {
            const vc = (l.videoCodec || "").toLowerCase();
            const ac = (l.audioCodec || "").toLowerCase();
            // hev1/hvc1 (HEVC) and ac-3/ec-3 (Dolby) are the usual culprits:
            // the browser's MSE pipeline can't decode them.
            const videoOk = !vc || /^(avc1|avc3|vp0?9|av01)/.test(vc);
            const audioOk = !ac || /^(mp4a|aac|opus|flac)/.test(ac);
            return videoOk && audioOk;
          });
          if (data.levels.length > 0 && decodable.length === 0) {
            const codecs = [...new Set(data.levels.map((l) => [l.videoCodec, l.audioCodec].filter(Boolean).join("+")))];
            setError(
              `This stream's codec (${codecs.join(", ") || "unknown"}) isn't supported by this browser — try the Backup source, or watch in an IPTV app.`
            );
            return;
          }
          if (data.levels && data.levels.length > 1) {
            setLevels(
              data.levels.map((l, i) => ({ index: i, height: l.height ?? null, bitrate: l.bitrate }))
            );
            // Re-apply a manual quality pick after a rebuild.
            const pref = preferredLevelRef.current;
            if (pref >= 0 && pref < data.levels.length) {
              instance.currentLevel = pref;
              setCurrentLevel(pref);
            }
          }
        });

        instance.on(HlsLib.Events.SUBTITLE_TRACKS_UPDATED, (_e, data) => {
          hlsSubs = data.subtitleTracks.map((t, i) => ({
            key: `hls:${t.id ?? i}`,
            label: trackLabel(t.name, t.lang, `Subtitles ${i + 1}`),
            lang: t.lang ?? null,
          }));
          // A rebuild drops the selection: restore it, else try the pref.
          if (currentHlsSub >= 0 && hlsSubs.some((o) => o.key === `hls:${currentHlsSub}`)) {
            instance.subtitleDisplay = true;
            instance.subtitleTrack = currentHlsSub;
          } else {
            currentHlsSub = -1;
          }
          publishSubs();
          applyPreferredSubOnce();
        });

        instance.on(HlsLib.Events.SUBTITLE_TRACK_SWITCH, (_e, data) => {
          currentHlsSub = instance.subtitleDisplay ? data.id : -1;
          publishSubs();
        });

        instance.on(HlsLib.Events.AUDIO_TRACKS_UPDATED, (_e, data) => {
          const opts = data.audioTracks.map((t, i) => ({
            id: t.id ?? i,
            label: trackLabel(t.name, t.lang, `Audio ${i + 1}`),
            lang: t.lang ?? null,
          }));
          setAudioOptions(opts.length > 1 ? opts : []);
          setCurrentAudio(instance.audioTrack);
          const pref = readPref(AUDIO_PREF_KEY);
          if (pref && opts.length > 1) {
            const m = opts.find((o) => o.lang && o.lang.toLowerCase().startsWith(pref.toLowerCase()));
            if (m && m.id !== instance.audioTrack) instance.audioTrack = m.id;
          }
        });

        instance.on(HlsLib.Events.AUDIO_TRACK_SWITCHED, (_e, data) => {
          setCurrentAudio(data.id);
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
        // IPTV sources buffer slowly (multi-MB FHD segments on mobile
        // networks): give the first fill far more slack than a normal CDN
        // stall — 12s kept resetting the player mid-startup.
        if (stalledFor > 45_000) {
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
      selectSubtitleRef.current = () => {};
      cleanupListeners();
    };
  }, [src, retryKey]);

  // Auto-hide the control bar while playing: show on any pointer/touch
  // activity over the player, hide after 3s of silence (only while playing
  // and no menu open).
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const wake = () => {
      setControlsVisible(true);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        const v = videoRef.current;
        if (v && !v.paused) setControlsVisible(false);
      }, 3000);
    };
    container.addEventListener("pointermove", wake);
    container.addEventListener("pointerdown", wake);
    container.addEventListener("touchstart", wake);
    wake();
    return () => {
      if (timer) clearTimeout(timer);
      container.removeEventListener("pointermove", wake);
      container.removeEventListener("pointerdown", wake);
      container.removeEventListener("touchstart", wake);
    };
  }, []);

  // Close any open menu on outside click / Escape.
  useEffect(() => {
    if (!openMenu) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const c = containerRef.current;
      if (c && !c.contains(e.target as Node)) setOpenMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [openMenu]);

  function selectLevel(index: number) {
    const hls = hlsRef.current;
    if (!hls) return;
    hls.currentLevel = index;
    preferredLevelRef.current = index;
    setCurrentLevel(index);
    setOpenMenu(null);
  }

  function selectSubtitle(key: string) {
    selectSubtitleRef.current(key);
    setOpenMenu(null);
  }

  function selectAudio(id: number) {
    const hls = hlsRef.current;
    if (!hls) return;
    hls.audioTrack = id;
    setCurrentAudio(id);
    const lang = audioOptions.find((o) => o.id === id)?.lang;
    if (lang) writePref(AUDIO_PREF_KEY, lang);
    setOpenMenu(null);
  }

  const qualityLabel =
    currentLevel === -1
      ? "Auto"
      : (() => {
          const l = levels.find((x) => x.index === currentLevel);
          return l?.height ? `${l.height}p` : l ? `${Math.round(l.bitrate / 1000)} kbps` : "Auto";
        })();
  const subLabel = currentSub === "off" ? "Off" : subOptions.find((o) => o.key === currentSub)?.label ?? "On";
  const audioLabel = audioOptions.find((o) => o.id === currentAudio)?.label ?? "Default";

  function retry() {
    setError(null);
    setRetryKey((k) => k + 1);
  }

  // Fullscreen with a CSS fallback: installed PWAs (standalone display mode)
  // frequently refuse element.requestFullscreen() or only resize the page —
  // which made the old expand button do nothing. When the API fails or is
  // unavailable, the container is pinned over the viewport with fixed
  // positioning instead ("css" mode), so the expand button ALWAYS works and
  // the watermark stays visible in both modes.
  function toggleFullscreen() {
    const el = containerRef.current;
    if (!el) return;
    if (fullscreenMode === "api") {
      document.exitFullscreen().catch(() => setFullscreenMode("off"));
      return;
    }
    if (fullscreenMode === "css") {
      setFullscreenMode("off");
      return;
    }
    const fsEl = document.fullscreenElement ?? (document as unknown as { webkitFullscreenElement?: Element }).webkitFullscreenElement;
    if (fsEl) {
      document.exitFullscreen?.().catch(() => {});
      setFullscreenMode("off");
      return;
    }
    const req = el.requestFullscreen?.bind(el) ?? (el as HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> }).webkitRequestFullscreen?.bind(el);
    if (req) {
      req().then(
        () => setFullscreenMode("api"),
        () => setFullscreenMode("css")
      );
    } else {
      setFullscreenMode("css");
    }
  }

  // Native-controls fullscreen put the <video> itself fullscreen; swap to
  // the container so the watermark rides along (API mode only).
  useEffect(() => {
    const fsElement = () =>
      (document.fullscreenElement ??
        (document as unknown as { webkitFullscreenElement?: Element }).webkitFullscreenElement ??
        null) as Element | null;
    const onFsChange = () => {
      const el = fsElement();
      if (el === videoRef.current && containerRef.current && fullscreenMode !== "css") {
        const c = containerRef.current;
        const swap = () => c.requestFullscreen?.().catch(() => setFullscreenMode("css"));
        if (document.exitFullscreen) {
          document.exitFullscreen().then(swap).catch(swap);
        } else {
          swap();
        }
        return;
      }
      if (!el && fullscreenMode === "api") setFullscreenMode("off");
    };
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
    };
  }, [fullscreenMode]);

  // Lock page scroll while in CSS fullscreen; Escape exits it.
  useEffect(() => {
    if (fullscreenMode !== "css") return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreenMode("off");
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [fullscreenMode]);

  const isFullscreen = fullscreenMode !== "off";

  return (
    <>
      <div
        ref={containerRef}
        className={`group relative aspect-video w-full overflow-hidden rounded-xl2 bg-void-950 ${
          fullscreenMode === "api" ? "!aspect-auto h-screen w-screen rounded-none" : ""
        }`}
        style={
          fullscreenMode === "css"
            ? { position: "fixed", inset: 0, zIndex: 9999, width: "100vw", height: "100vh", borderRadius: 0 }
            : undefined
        }
      >
        {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
        <video
          ref={videoRef}
          playsInline
          className="h-full w-full"
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onVolumeChange={(e) => {
            const v = e.currentTarget;
            setMuted(v.muted);
            setVolume(v.volume);
          }}
        />

        {/* ARENA LIVE overlay so the broadcaster's own burned-in logo is
            covered. Sits above the video (z-10) but below hls.js's native
            text-track subtitle layer (z-index 2147483647), so subtitles
            stay readable. Non-interactive → clicks pass through to the
            native controls underneath. Anchored to whichever corner the
            admin picked; inset a little so it sits inside the safe area.
            For a right-side anchor we use the LEFT edge of the image at
            `right: inset` (not right-edge alignment) so it can be pushed
            fully off the screen edge when the admin wants it gone. */}
        {watermark.enabled && !error && (
          <img
            src={watermark.logoUrl || "/logo-watermark.svg"}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="pointer-events-none select-none absolute z-10"
            style={{
              top: `${6 + watermark.nudgeY}%`,
              ...(watermark.side === "right"
                ? { right: `${4 - watermark.nudgeX}%` }
                : { left: `${4 - watermark.nudgeX}%` }),
              width: `${watermark.size}px`,
              opacity: watermark.opacity,
              filter: "drop-shadow(0 1px 3px rgba(0,0,0,0.55))",
            }}
          />
        )}

        {/* Autoplay-blocked overlay: Chrome/Safari refuse to start unmuted
            playback without a user gesture. Segments keep loading, the
            timeline keeps growing, but play() silently rejects — show a big
            tap target instead of an eternal buffering spinner. One click
            both starts playback and counts as the gesture that lifts the
            block for the rest of the session. */}
        {needsTap && !error && (
          <button
            type="button"
            aria-label="Play"
            onClick={() => {
              userPausedRef.current();
              setNeedsTap(false);
              const v = videoRef.current;
              if (v) v.play().catch(() => {});
            }}
            className="absolute inset-0 z-20 flex items-center justify-center bg-void-950/40"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-ion-500/90 text-void-950 shadow-lg transition-transform hover:scale-105">
              <Play size={28} fill="currentColor" />
            </span>
          </button>
        )}

        {/* Custom bottom control bar (professional-broadcast style): transport
            left, utilities right, auto-hides after 3s of no interaction while
            playing. Menus open INSIDE the player (quality/subs/audio live in
            this bar now, replacing the old external bar below the player). */}
        {!error && (
          <div
            className={`absolute inset-x-0 bottom-0 z-20 transition-opacity duration-300 ${
              controlsVisible || !isPlaying || openMenu ? "opacity-100" : "pointer-events-none opacity-0"
            }`}
            style={{ background: "linear-gradient(to top, rgba(0,0,0,0.85), rgba(0,0,0,0.45) 60%, transparent)" }}
            onMouseMove={() => setControlsVisible(true)}
          >
            <div className="flex items-center gap-1 px-2 pb-1.5 pt-4 sm:gap-1.5 sm:px-3">
              <button
                type="button"
                onClick={() => {
                  const v = videoRef.current;
                  if (!v) return;
                  if (v.paused) v.play().catch(() => {});
                  else v.pause();
                }}
                aria-label={isPlaying ? "Pause" : "Play"}
                className="rounded-md p-2 text-white/90 transition-colors hover:bg-white/10 hover:text-white"
              >
                {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
              </button>

              <div className="group/vol flex items-center">
                <button
                  type="button"
                  onClick={() => {
                    const v = videoRef.current;
                    if (v) v.muted = !v.muted;
                  }}
                  aria-label={muted ? "Unmute" : "Mute"}
                  className="rounded-md p-2 text-white/90 transition-colors hover:bg-white/10 hover:text-white"
                >
                  {muted || volume === 0 ? <VolumeX size={18} /> : volume < 0.5 ? <Volume1 size={18} /> : <Volume2 size={18} />}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={muted ? 0 : volume}
                  onChange={(e) => {
                    const v = videoRef.current;
                    if (!v) return;
                    v.volume = Number(e.target.value);
                    v.muted = Number(e.target.value) === 0;
                  }}
                  aria-label="Volume"
                  className="h-1 w-0 cursor-pointer appearance-none rounded-full bg-white/25 opacity-0 transition-all duration-200 accent-ion-500 group-hover/vol:w-14 group-hover/vol:opacity-100 sm:group-hover/vol:w-20"
                />
              </div>

              <span className="ml-1 flex items-center gap-1.5 rounded-full bg-signal-red/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> Live
              </span>

              <div className="flex-1" />

              {levels.length > 1 && (
                <PlayerMenu
                  icon={<Settings size={17} />}
                  title=""
                  value={qualityLabel}
                  open={openMenu === "quality"}
                  onToggle={() => setOpenMenu((m) => (m === "quality" ? null : "quality"))}
                  dark
                  items={[
                    { key: "-1", label: "Auto", active: currentLevel === -1, onSelect: () => selectLevel(-1) },
                    ...[...levels]
                      .sort((a, b) => (b.height ?? b.bitrate) - (a.height ?? a.bitrate))
                      .map((l) => ({
                        key: String(l.index),
                        label: l.height ? `${l.height}p` : `${Math.round(l.bitrate / 1000)} kbps`,
                        active: currentLevel === l.index,
                        onSelect: () => selectLevel(l.index),
                      })),
                  ]}
                />
              )}

              {subOptions.length > 0 && (
                <PlayerMenu
                  icon={<Subtitles size={17} />}
                  title=""
                  value={subLabel}
                  open={openMenu === "subs"}
                  onToggle={() => setOpenMenu((m) => (m === "subs" ? null : "subs"))}
                  dark
                  items={[
                    { key: "off", label: "Off", active: currentSub === "off", onSelect: () => selectSubtitle("off") },
                    ...subOptions.map((o) => ({
                      key: o.key,
                      label: o.label,
                      active: currentSub === o.key,
                      onSelect: () => selectSubtitle(o.key),
                    })),
                  ]}
                />
              )}

              {audioOptions.length > 1 && (
                <PlayerMenu
                  icon={<AudioLines size={17} />}
                  title=""
                  value={audioLabel}
                  open={openMenu === "audio"}
                  onToggle={() => setOpenMenu((m) => (m === "audio" ? null : "audio"))}
                  dark
                  items={audioOptions.map((o) => ({
                    key: String(o.id),
                    label: o.label,
                    active: currentAudio === o.id,
                    onSelect: () => selectAudio(o.id),
                  }))}
                />
              )}

              {"pictureInPictureEnabled" in document && (
                <button
                  type="button"
                  onClick={() => {
                    const v = videoRef.current;
                    if (!v) return;
                    if (document.pictureInPictureElement) document.exitPictureInPicture().catch(() => {});
                    else v.requestPictureInPicture?.().catch(() => {});
                  }}
                  aria-label="Picture in picture"
                  className="hidden rounded-md p-2 text-white/90 transition-colors hover:bg-white/10 hover:text-white sm:block"
                >
                  <PictureInPicture2 size={17} />
                </button>
              )}

              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? "Exit full screen" : "Full screen"}
                className="rounded-md p-2 text-white/90 transition-colors hover:bg-white/10 hover:text-white"
              >
                {isFullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
              </button>
            </div>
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

    </>
  );
}

function PlayerMenu({
  icon,
  title,
  value,
  open,
  onToggle,
  items,
  dark,
}: {
  icon: ReactNode;
  title: string;
  value: string;
  open: boolean;
  onToggle: () => void;
  items: { key: string; label: string; active: boolean; onSelect: () => void }[];
  dark?: boolean;
}) {
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onToggle}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${title}: ${value}`}
        className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-xs transition-colors ${
          dark
            ? `text-white/90 hover:bg-white/10 hover:text-white ${open ? "bg-white/15 text-white" : ""}`
            : `hover:bg-void-800 ${open ? "bg-void-800 text-mist-100" : "text-mist-300"}`
        }`}
      >
        <span className={dark ? "text-white/80" : "text-mist-700"}>{icon}</span>
        {title && <span className={dark ? "hidden text-white/60 sm:inline" : "hidden text-mist-700 sm:inline"}>{title}</span>}
        <span className={`max-w-[9rem] truncate ${dark ? "font-medium text-white" : "text-mist-100"}`}>{value}</span>
        <ChevronDown size={12} className={`transition-transform ${dark ? "text-white/60" : "text-mist-700"} ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div
          role="menu"
          className={`absolute bottom-full z-30 mb-2 max-h-64 min-w-[150px] overflow-y-auto rounded-lg border py-1 shadow-lg ${
            dark ? "border-white/15 bg-void-900/95 backdrop-blur" : "left-0 top-full mt-1 border-void-700 bg-void-900"
          }`}
        >
          {items.map((it) => (
            <button
              key={it.key}
              type="button"
              role="menuitemradio"
              aria-checked={it.active}
              onClick={it.onSelect}
              className={`flex w-full items-center justify-between gap-3 px-3 py-1.5 text-left text-xs hover:bg-white/10 ${
                it.active ? (dark ? "text-ion-400" : "text-ion-500") : dark ? "text-white/85" : "text-mist-300"
              }`}
            >
              <span className="truncate">{it.label}</span>
              {it.active && <Check size={12} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
