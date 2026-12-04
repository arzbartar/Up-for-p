"use client";

import { useEffect, useState } from "react";

const FALLBACK = "/icon-192.png"; // our own mark when no badge resolves

// Team crest fetched by name via /api/team-logo (TheSportsDB, cached
// server-side in Supabase). One shared client cache per page load, so N
// cards showing the same team fire a single network request.
const memo = new Map<string, string>();

function useBadge(name: string): string {
  const [src, setSrc] = useState(() => memo.get(name) ?? FALLBACK);

  useEffect(() => {
    if (!name || memo.has(name)) return;
    let cancelled = false;
    fetch(`/api/team-logo?name=${encodeURIComponent(name)}`)
      .then((r) => r.json() as Promise<{ logo: string | null }>)
      .then(({ logo }) => {
        const url = logo || FALLBACK;
        memo.set(name, url);
        if (!cancelled) setSrc(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [name]);

  return src;
}

export function TeamBadge({
  name,
  size = 28,
  className = "",
}: {
  name: string | null;
  size?: number;
  className?: string;
}) {
  const src = useBadge(name ?? "");
  if (!name) return <span style={{ width: size, height: size }} className={className} />;
  return (
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      className={`shrink-0 object-contain ${className}`}
      onError={(e) => {
        // Broken badge URL → our generic mark, remembered for the session.
        memo.set(name, FALLBACK);
        (e.target as HTMLImageElement).src = FALLBACK;
      }}
    />
  );
}
