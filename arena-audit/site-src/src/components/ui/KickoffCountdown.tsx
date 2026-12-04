"use client";

import { useEffect, useState } from "react";

function fmt(d: Date, locale = "en-GB") {
  return d.toLocaleString(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Kick-off line: countdown for upcoming matches (only when within 24h —
 * "in 2h 15m"; otherwise local date/time), live badge while playing,
 * plain local time for finished ones. Updates every 30s.
 */
export function KickoffCountdown({
  iso,
  status,
  locale = "en-GB",
}: {
  iso: string;
  status?: string;
  locale?: string;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const ko = new Date(iso);
  if (isNaN(ko.getTime())) return null;

  if (status === "live") {
    return <span className="font-medium text-red-400">● LIVE</span>;
  }
  if (status === "ended") {
    return <span>{fmt(ko, locale)}</span>;
  }

  const diffMs = ko.getTime() - now;
  if (diffMs > 0 && diffMs < 24 * 3600_000) {
    const mins = Math.round(diffMs / 60_000);
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    const label = h > 0 ? `${h}h ${m}m` : `${m}m`;
    return (
      <span>
        starts in <span className="font-medium text-ion-400">{label}</span>
      </span>
    );
  }
  return <span>{fmt(ko, locale)}</span>;
}
