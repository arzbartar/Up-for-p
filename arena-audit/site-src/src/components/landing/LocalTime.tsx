"use client";

import { useEffect, useState } from "react";

/** Server renders the time in the locale's main timezone; the browser then
 *  re-renders it in the visitor's own timezone. */
export function LocalTime({ iso, lang, fallbackTz }: { iso: string; lang: string; fallbackTz: string }) {
  const fmt = (tz?: string) =>
    new Date(iso).toLocaleString(lang, {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      ...(tz ? { timeZone: tz } : {}),
    });
  const [text, setText] = useState(() => fmt(fallbackTz));
  useEffect(() => {
    setText(fmt());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iso, lang]);
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {text}
    </time>
  );
}
