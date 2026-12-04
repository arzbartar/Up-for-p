"use client";

import { useState } from "react";
import { useSettings } from "@/lib/settings/SettingsContext";

// App-update popup: shown site-wide when the admin enables it (Settings ->
// update_popup_enabled). Dismissible — stays hidden for 7 days per device
// via localStorage so it doesn't nag returning visitors.
export default function UpdatePopup() {
  const settings = useSettings();
  const enabled =
    settings.updatePopupEnabled === true ||
    settings.updatePopupEnabled === "true" ||
    settings.updatePopupEnabled === "1";
  const title = settings.updatePopupTitle || "New Version Available";
  const text =
    settings.updatePopupText ||
    "A new version of the Arena Live app is out. Please update for the best experience.";
  const image = settings.updatePopupImage || "";

  const [dismissed, setDismissed] = useState<string | null>(null);
  if (!enabled || typeof window === "undefined") return null;

  const KEY = "al_update_popup_dismissed_at";
  const DISMISS_MS = 7 * 24 * 60 * 60 * 1000;
  let hidden = dismissed !== null;
  if (!hidden) {
    try {
      const at = Number(localStorage.getItem(KEY) || 0);
      hidden = at > 0 && Date.now() - at < DISMISS_MS;
    } catch {
      /* storage blocked — show popup */
    }
  }
  if (hidden) return null;

  const close = () => {
    setDismissed(String(Date.now()));
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {
      /* ignore */
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      onClick={close}
    >
      <div
        className="w-full max-w-sm overflow-hidden rounded-2xl border border-void-700 bg-void-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt={title} className="h-44 w-full object-cover" />
        ) : (
          <div className="flex h-28 items-center justify-center bg-gradient-to-b from-[#1a2233] to-void-900">
            <span className="text-xl font-extrabold tracking-wide text-mist-100">
              ARENA<span className="text-[#e53935]">LIVE</span>
            </span>
          </div>
        )}
        <div className="p-5 text-center">
          <h3 className="text-lg font-bold text-mist-100">🚀 {title}</h3>
          <p className="mt-2 whitespace-pre-line text-sm leading-6 text-mist-700">{text}</p>
          <a
            href="/app"
            onClick={close}
            className="mt-4 block rounded-xl bg-[#e53935] px-4 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90"
          >
            Update now
          </a>
          <button
            onClick={close}
            className="mt-2 text-xs text-mist-700 underline-offset-2 hover:text-mist-100 hover:underline"
          >
            Later
          </button>
        </div>
      </div>
    </div>
  );
}
