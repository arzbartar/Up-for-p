"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth/AuthContext";

// Prediction tab (client component). FotMob-style voting: pick the outcome
// (home / draw / away) with team logos, plus an optional exact score.
// Scoring: correct outcome = 2 pts; exact score = 5 pts (outcome implied).

const REWARD_TEXT = "Top 3 predictors each month win 1 month of Premium.";
const GOALS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

type Outcome = "home" | "draw" | "away";

export function PredictionClient({
  fotmobId,
  kickoff,
  homeName,
  awayName,
  homeLogo,
  awayLogo,
}: {
  fotmobId: number;
  kickoff: string | null;
  homeName: string;
  awayName: string;
  homeLogo: string | null;
  awayLogo: string | null;
}) {
  const { user } = useAuth();
  const [mine, setMine] = useState<{ outcome?: string; homeGoals?: number | null; awayGoals?: number | null } | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [h, setH] = useState("");
  const [a, setA] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const locked = kickoff ? Date.now() > new Date(kickoff).getTime() : false;

  useEffect(() => {
    let alive = true;
    fetch(`/api/predictions/match/${fotmobId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive || !d) return;
        setTotal(d.total ?? 0);
        if (d.mine) {
          setMine(d.mine);
          setOutcome((d.mine.outcome as Outcome) ?? null);
          setH(d.mine.homeGoals != null ? String(d.mine.homeGoals) : "");
          setA(d.mine.awayGoals != null ? String(d.mine.awayGoals) : "");
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [fotmobId]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || outcome == null) return;
    setBusy(true);
    setMsg(null);
    try {
      // Exact score optional; when given, the outcome is derived from it.
      const hasScore = h !== "" && a !== "";
      const res = await fetch(`/api/predictions/match/${fotmobId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outcome,
          ...(hasScore ? { homeGoals: Number(h), awayGoals: Number(a) } : {}),
          kickoff,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMsg(d.error ?? "Could not save your prediction.");
      } else {
        setMine({ outcome, homeGoals: hasScore ? Number(h) : null, awayGoals: hasScore ? Number(a) : null });
        setMsg("Prediction saved — good luck!");
        fetch(`/api/predictions/match/${fotmobId}`).then((r) => r.json()).then((d2) => d2 && setTotal(d2.total ?? 0)).catch(() => {});
      }
    } catch {
      setMsg("Network error — try again.");
    } finally {
      setBusy(false);
    }
  }

  const btn = (o: Outcome, label: React.ReactNode) => (
    <button
      type="button"
      onClick={() => setOutcome(o)}
      className={`flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border px-3 py-4 text-sm font-semibold transition-colors ${
        outcome === o
          ? "border-ion-500 bg-ion-500/15 text-mist-100"
          : "border-void-700 bg-void-900 text-mist-300 hover:border-ion-500/50"
      }`}
    >
      {label}
    </button>
  );

  const outcomeLabel = (o: string) =>
    o === "home" ? homeName : o === "away" ? awayName : "a draw";

  if (locked) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <RewardBanner />
        <div className="rounded-xl border border-void-700 bg-void-900/60 px-5 py-6 text-center">
          <p className="font-display text-sm text-mist-100">Voting is closed</p>
          <p className="mt-1.5 text-xs text-mist-700">
            {mine?.outcome
              ? `You picked ${outcomeLabel(mine.outcome)}${mine.homeGoals != null ? ` (${mine.homeGoals}–${mine.awayGoals})` : ""}.`
              : "You didn't place a prediction for this match."}{" "}
            {total != null ? `${total} ${total === 1 ? "prediction" : "predictions"} in total.` : ""}
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl space-y-4">
        <RewardBanner />
        <div className="rounded-xl border border-dashed border-void-700 bg-void-900/50 px-5 py-6 text-center">
          <p className="font-display text-sm text-mist-100">Who wins this match?</p>
          <p className="mt-1.5 text-xs leading-5 text-mist-700">
            Sign in to pick the outcome, predict the exact score and climb the monthly leaderboard.
          </p>
          <a href="/signin" className="mt-3 inline-block rounded-lg bg-ion-500 px-5 py-2 text-xs font-bold text-void-950 hover:bg-ion-400">
            Sign in to predict
          </a>
          {total != null && <p className="mt-3 text-xs text-mist-700">{total} {total === 1 ? "user has" : "users have"} predicted so far.</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <RewardBanner />
      <form onSubmit={submit} className="rounded-xl border border-void-700 bg-void-900/60 px-5 py-5">
        <p className="text-center font-display text-sm text-mist-100">Who wins this match?</p>

        {/* FotMob-style voting row: [logo HOME] [DRAW] [AWAY logo] */}
        <div className="mt-4 flex items-stretch gap-2">
          {btn("home", <>
            {homeLogo && <img src={homeLogo} alt="" width={26} height={26} className="h-[26px] w-[26px] object-contain" />}
            <span className="max-w-[110px] truncate">{homeName}</span>
          </>)}
          {btn("draw", <span>Draw</span>)}
          {btn("away", <>
            {awayLogo && <img src={awayLogo} alt="" width={26} height={26} className="h-[26px] w-[26px] object-contain" />}
            <span className="max-w-[110px] truncate">{awayName}</span>
          </>)}
        </div>

        {/* Optional exact score — clear boxed input like "2 – 1" */}
        <div className="mt-4 rounded-xl border border-void-700 bg-void-900 px-4 py-3">
          <p className="text-center text-xs text-mist-700">Optional — predict the exact score for 5 pts</p>
          <div className="mt-2 flex items-center justify-center gap-3">
            <select
              value={h}
              onChange={(e) => setH(e.target.value)}
              className="h-12 w-20 rounded-lg border border-void-700 bg-void-950 px-2 text-center text-xl font-bold text-mist-100 focus:border-ion-500 focus:outline-none"
              aria-label="Home goals (optional exact score)"
            >
              <option value="">-</option>
              {GOALS.map((n) => (
                <option key={n} value={String(n)} className="bg-void-950">{n}</option>
              ))}
            </select>
            <span className="text-lg font-bold text-mist-700">–</span>
            <select
              value={a}
              onChange={(e) => setA(e.target.value)}
              className="h-12 w-20 rounded-lg border border-void-700 bg-void-950 px-2 text-center text-xl font-bold text-mist-100 focus:border-ion-500 focus:outline-none"
              aria-label="Away goals (optional exact score)"
            >
              <option value="">-</option>
              {GOALS.map((n) => (
                <option key={n} value={String(n)} className="bg-void-950">{n}</option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="submit" disabled={busy || outcome == null}
          className="mx-auto mt-4 block rounded-lg bg-ion-500 px-6 py-2 text-sm font-bold text-void-950 transition-colors hover:bg-ion-400 disabled:opacity-40"
        >
          {busy ? "Saving…" : mine?.outcome ? "Update prediction" : "Submit prediction"}
        </button>
        {msg && <p className="mt-3 text-center text-xs text-mist-300">{msg}</p>}
        {total != null && <p className="mt-2 text-center text-xs text-mist-700">{total} {total === 1 ? "user has" : "users have"} predicted so far.</p>}
      </form>
    </div>
  );
}

function RewardBanner() {
  return (
    <div className="rounded-xl border border-ion-500/30 bg-ion-500/5 px-4 py-3 text-center text-xs text-ion-400">
      🏆 {REWARD_TEXT}
    </div>
  );
}
