"use client";

import { useSettings } from "@/lib/settings/SettingsContext";

/**
 * Site-wide emergency notice (war / internet outage / maintenance), toggled
 * from the admin panel. Rendered as a thin bar above everything so visitors
 * immediately know why streams may be stale. Text is admin-controlled
 * (Persian-friendly; dir=rtl when the text is mostly RTL characters).
 */
function looksRtl(text: string) {
  const rtl = (text.match(/[\u0600-\u06FF]/g) || []).length;
  const ltr = (text.match(/[A-Za-z]/g) || []).length;
  return rtl > ltr;
}

export function EmergencyBanner() {
  const { emergencyBanner } = useSettings();
  if (!emergencyBanner.enabled || !emergencyBanner.text.trim()) return null;

  const isGreen = emergencyBanner.color !== "orange";

  return (
    <div
      dir={looksRtl(emergencyBanner.text) ? "rtl" : "ltr"}
      role="status"
      className={
        "w-full px-4 py-2 text-center text-xs font-medium " +
        (isGreen
          ? "bg-[#16A34A]/15 text-[#22C55E]"
          : "bg-signal-amber/15 text-signal-amber")
      }
    >
      {emergencyBanner.text}
    </div>
  );
}
