"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Fire-and-forget page-view beacon. Dedupes per path per 30 minutes in
 * localStorage so reloads / SPA re-visits don't inflate the daily stats.
 */
export function ViewBeacon() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname || pathname.startsWith("/admin") || pathname.startsWith("/signin")) return;
    try {
      const key = `vb:${pathname}`;
      const last = Number(localStorage.getItem(key) ?? 0);
      const now = Date.now();
      if (now - last < 30 * 60 * 1000) return;
      localStorage.setItem(key, String(now));
    } catch {
      /* private mode — still send, dedupe unavailable */
    }
    void fetch("/api/track", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: pathname }),
      keepalive: true,
    }).catch(() => {});
  }, [pathname]);

  return null;
}
