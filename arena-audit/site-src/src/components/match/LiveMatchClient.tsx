"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Lock, Bell, BellRing, Eye , Clock } from "lucide-react";
import { Card, Badge, ErrorState, Skeleton, Button } from "@/components/ui/Primitives";
import { StreamPlayer } from "@/components/player/StreamPlayer";
import { EmbedCodeBox } from "@/components/embed/EmbedCodeBox";
import { AppOnlyGate } from "@/components/match/AppOnlyGate";
import { GoogleSourcePromo } from "@/components/layout/GoogleSourcePromo";
import { DonateButton } from "@/components/donate/DonateButton";
import { useAuth } from "@/lib/auth/AuthContext";
import { competitionUrl } from "@/lib/utils/slug";

interface MatchDetail {
  id: string;
  title: string;
  format: "vs" | "event";
  home_team: string | null;
  away_team: string | null;
  competition: string | null;
  kickoff_at: string;
  status: "upcoming" | "live" | "ended";
  canWatch: boolean;
  appOnly: boolean;
  publicEmbed?: boolean;
  publicEmbedBackup?: boolean;
  publicEmbedBackup2?: boolean;
  embeds?: { slot: number; label: string; code: string }[];
  kickoffGate?: boolean;
  msToKickoff?: number;
  isFollowing: boolean;
  viewerCount: number;
  streams: {
    embed: string | null;
    embedBackup: string | null;
    embedBackup2: string | null;
    hlsUrl: string | null;
    embedIran?: string | null;
    hlsUrlIran?: string | null;
    hlsUrlIranBackup?: string | null;
    hlsUrlIranBackup2?: string | null;
  } | null;
}

function formatCountdown(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export function LiveMatchClient({
  id,
  homeLogo,
  awayLogo,
}: {
  id: string;
  homeLogo?: string | null;
  awayLogo?: string | null;
}) {
  const { user } = useAuth();
  const [data, setData] = useState<MatchDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [followBusy, setFollowBusy] = useState(false);
  // Active embed code for the under-player copy box (switching Main/Backup updates it).
  const [activeEmbed, setActiveEmbed] = useState<string | null>(null);
  const [activeSlot, setActiveSlot] = useState<number | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Tick every second while the kickoff gate is showing its countdown.
  useEffect(() => {
    if (!data?.kickoffGate) return;
    const t = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, [data?.kickoffGate]);

  // When the gate should have lifted (10 min to kickoff), re-fetch to get
  // the now-unlocked streams.
  useEffect(() => {
    if (!data?.kickoffGate || data.msToKickoff === undefined) return;
    const liftAt = Date.now() + data.msToKickoff - 10 * 60 * 1000;
    const wait = Math.max(1000, liftAt - Date.now() + 2000);
    const t = setTimeout(() => {
      fetch(`/api/matches/${id}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d && setData(d))
        .catch(() => {});
    }, wait);
    return () => clearTimeout(t);
  }, [data?.kickoffGate, data?.msToKickoff, id]);

  // Public-readable endpoint — returns canWatch:false for signed-out
  // visitors, so match info is visible but the stream isn't.
  useEffect(() => {
    fetch(`/api/matches/${id}`)
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Could not load match.");
        return res.json();
      })
      .then(setData)
      .catch((err) => setError(err.message));
  }, [id, user]);

  // Client-side kickoff reminder for followed matches — fires a browser
  // notification when the tab/PWA is open at kickoff time. This is not a
  // background push: if the tab is fully closed, nothing fires. Real
  // background push needs a service worker + a push server, which this
  // doesn't set up.
  useEffect(() => {
    if (!data || !data.isFollowing || data.status !== "upcoming") return;
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;

    const msUntilKickoff = new Date(data.kickoff_at).getTime() - Date.now();
    if (msUntilKickoff <= 0 || msUntilKickoff > 24 * 60 * 60 * 1000) return;

    const label = data.format === "event" ? data.title : `${data.home_team} vs ${data.away_team}`;
    const timer = setTimeout(() => {
      new Notification("Starting now on Arena Live", { body: label });
    }, msUntilKickoff);
    return () => clearTimeout(timer);
  }, [data]);

  // Live viewer count — ping while an actual stream is on screen so the
  // count reflects real watchers, not just page visits.
  useEffect(() => {
    if (!data?.canWatch || !data.streams?.embed) return;

    let cancelled = false;
    async function beat() {
      try {
        const res = await fetch(`/api/matches/${id}/viewers`);
        if (!res.ok || cancelled) return;
        const body = await res.json();
        setData((prev) => (prev ? { ...prev, viewerCount: body.count } : prev));
      } catch {
        // A missed heartbeat just means the count is a beat stale — fine.
      }
    }

    beat();
    const interval = setInterval(beat, 15000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [id, data?.canWatch, data?.streams?.embed]);

  async function toggleFollow() {
    if (!data || !user || followBusy) return;
    setFollowBusy(true);
    const next = !data.isFollowing;
    try {
      if (next && typeof Notification !== "undefined" && Notification.permission === "default") {
        await Notification.requestPermission();
      }
      await fetch(`/api/matches/${id}/follow`, { method: next ? "POST" : "DELETE" });
      setData((prev) => (prev ? { ...prev, isFollowing: next } : prev));
    } finally {
      setFollowBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-6 py-8 space-y-6">
      <DonateButton />
      <div className="flex justify-center">
        <GoogleSourcePromo />
      </div>
      <p className="font-display text-2xl text-mist-100">Match</p>

      {!data && !error && <Skeleton className="aspect-video w-full" />}
      {error && <ErrorState description={error} />}

      {data && (
        <>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-mist-100">
                {data.format === "event" ? (
                  data.title
                ) : (
                  <>
                    {homeLogo && <img src={homeLogo} alt="" width={20} height={20} className="mr-1.5 inline-block h-5 w-5 object-contain align-middle" />}
                    {data.home_team} <span className="text-mist-700">vs</span> {data.away_team}
                    {awayLogo && <img src={awayLogo} alt="" width={20} height={20} className="ml-1.5 inline-block h-5 w-5 object-contain align-middle" />}
                  </>
                )}
              </p>
              <p className="text-xs text-mist-700 mt-1">
                {data.competition ? (
                  <>
                    <Link href={competitionUrl(data.competition)} className="hover:text-mist-300 hover:underline">
                      {data.competition}
                    </Link>
                    {" · "}
                  </>
                ) : null}
                {new Date(data.kickoff_at).toLocaleString()}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {data.viewerCount > 0 && (
                <span className="flex items-center gap-1 text-xs text-mist-700">
                  <Eye size={13} /> {data.viewerCount} watching
                </span>
              )}
              {user && (
                <button
                  onClick={toggleFollow}
                  disabled={followBusy}
                  className={`flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                    data.isFollowing
                      ? "border-ion-500/50 bg-ion-500/10 text-ion-500"
                      : "border-void-700 text-mist-700 hover:text-mist-300"
                  }`}
                  aria-label={data.isFollowing ? "Unfollow match" : "Follow match for a reminder"}
                >
                  {data.isFollowing ? <BellRing size={14} /> : <Bell size={14} />}
                </button>
              )}
              <Badge tone={data.status === "live" ? "live" : data.status === "upcoming" ? "preview" : "default"}>
                {data.status.toUpperCase()}
              </Badge>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-1 lg:items-start">
            <div>
              {data.appOnly ? (
                <AppOnlyGate />
              ) : data.canWatch ? (
                <StreamPlayer
                  embedCode={data.streams?.embed ?? null}
                  embedCodeBackup={data.streams?.embedBackup ?? null}
                  embedCodeBackup2={data.streams?.embedBackup2 ?? null}
                  hlsUrl={data.streams?.hlsUrl ?? null}
                  embedIran={data.streams?.embedIran ?? null}
                  hlsUrlIran={data.streams?.hlsUrlIran ?? null}
                  hlsUrlIranBackup={data.streams?.hlsUrlIranBackup ?? null}
                  hlsUrlIranBackup2={data.streams?.hlsUrlIranBackup2 ?? null}
                  onActiveEmbedChange={(code, slot) => {
                    setActiveEmbed(code);
                    setActiveSlot(slot ?? null);
                  }}
                />
              ) : data.kickoffGate && data.msToKickoff !== undefined ? (
                <Card className="flex aspect-video flex-col items-center justify-center gap-3 text-center">
                  <Clock size={28} className="text-ion-500" />
                  <p className="text-xs uppercase tracking-wide text-mist-700">Stream unlocks 10 minutes before kickoff</p>
                  <p className="font-mono text-3xl font-bold tabular-nums text-mist-100" aria-live="polite">
                    {formatCountdown(Math.max(0, new Date(data.kickoff_at).getTime() - nowTick))}
                  </p>
                  <p className="text-sm text-mist-300">until kickoff</p>
                </Card>
              ) : (
                <Card className="flex aspect-video flex-col items-center justify-center gap-3 text-center">
                  <Lock size={24} className="text-mist-700" />
                  <p className="text-sm text-mist-300">Sign in to watch this match.</p>
                  <Link href="/signin">
                    <Button>Sign in</Button>
                  </Link>
                </Card>
              )}

              {/* Under-player embed copy box — shown when admin ticked "Publish embed",
                  even if the match is app-only / locked: the iframe code is public by
                  design (same code the site itself plays) and stays in sync with the
                  active server (Main / Backup 1 / Backup 2). Site-only: not in the app. */}

            </div>

            {/* Chat disabled: heavy endpoint, bot abuse (CPU exceeded). */}
          </div>

          {/* ── Embed copy box: its own card, below the whole player block ── */}
          {data && (() => {
                // Own separated card — deliberately placed below the player block
                // (never inside / overlapping the player or its switch buttons).
                // The copy box mirrors what the user is watching: Main → embed of
                // Main, Backup 2 → embed of Backup 2; before kickoff / locked it
                // defaults to the first ticked slot. Only ticked slots exist.
                const publishable = data.embeds ?? [];
                if (publishable.length === 0) return null;
                const current = (activeSlot !== null ? publishable.find((e) => e.slot === activeSlot) : null) ?? publishable[0];
                if (!current) return null;
                return (
                  <div className="mt-8 rounded-xl2 border border-ion-500/40 bg-white px-4 py-3 shadow-md shadow-ion-500/10">
                    <span className="text-xs font-bold text-void-900 shrink-0">📋 Embed</span>
                    <div className="flex items-center min-w-0 flex-1">
                      <EmbedCodeBox code={current.code} light compact label={current.label} />
                    </div>
                  </div>
                );
          })}
        </>
      )}
    </div>
  );
}
