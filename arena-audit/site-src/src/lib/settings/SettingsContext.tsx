"use client";

import { createContext, useContext, useEffect, useState, ReactNode } from "react";

export interface SocialLinks {
  x?: string;
  youtube?: string;
  discord?: string;
  telegram?: string;
  instagram?: string;
  updatePopupEnabled?: boolean | string;
  updatePopupTitle?: string;
  updatePopupText?: string;
  updatePopupImage?: string;
}

// On-player watermark (ARENA LIVE logo) shown over DIRECT .m3u8 streams
// (our own HlsPlayer) so the broadcaster's own burned-in logo can be
// visually covered. Embed iframes are third-party pages — not touched.
export interface Watermark {
  enabled: boolean;
  side: "left" | "right";
  size: number; // px width of the logo
  // Fully opaque by default: a translucent logo lets the broadcaster's
  // burned-in logo show through underneath.
  opacity: number; // 0..1
  // Fine-position nudge as a % of the player width/height. Lets the admin
  // line the logo up exactly over the broadcaster's burned-in bug (or push
  // it off the edge entirely). Positive nudgeX moves it away from its edge.
  nudgeX: number;
  nudgeY: number;
  // Custom logo image URL. Empty = use the bundled /logo.svg. Can be an
  // absolute URL or an own-domain hosted image (/api/image/<file_id>).
  logoUrl: string;
}

export const DEFAULT_WATERMARK: Watermark = {
  enabled: true,
  side: "right",
  size: 56,
  // Fully opaque by default: a translucent logo lets the broadcaster's
  // burned-in logo show through — the exact problem this feature exists
  // to solve. The admin can lower it deliberately.
  opacity: 1,
  nudgeX: 0,
  nudgeY: 0,
  logoUrl: "",
};

// Adsterra ad unit codes (raw snippets) per slot. Empty = slot not rendered.
// Each slot can be an entry {code, enabled} (new shape) or a plain string
// (legacy shape from the first release) — readers normalize both.
export interface AdSlotEntry {
  code: string;
  enabled: boolean;
}
export interface AdCodes {
  socialBar?: string | AdSlotEntry;
  nativeBanner?: string | AdSlotEntry;
  banner728?: string | AdSlotEntry;
  banner320?: string | AdSlotEntry;
  banner300?: string | AdSlotEntry;
}
export const DEFAULT_AD_CODES: AdCodes = {};

/** Normalize either shape to an entry; disabled/empty → code "" (not rendered). */
export function adSlotEntry(v?: string | AdSlotEntry): AdSlotEntry {
  if (!v) return { code: "", enabled: false };
  if (typeof v === "string") return { code: v, enabled: true };
  return { code: v.code ?? "", enabled: v.enabled !== false && !!v.code };
}
/** The snippet to inject, or undefined when the slot is off. */
export function adSlotCode(v?: string | AdSlotEntry): string | undefined {
  const e = adSlotEntry(v);
  return e.enabled ? e.code : undefined;
}

interface Settings {
  channelsEnabled: boolean;
  socials: SocialLinks;
  updatePopupEnabled?: boolean | string;
  updatePopupTitle?: string;
  updatePopupText?: string;
  updatePopupImage?: string;
  watermark: Watermark;
  referralEnabled: boolean;
  emergencyBanner: { enabled: boolean; text: string; color?: "green" | "orange" };
  adCodes: AdCodes;
}

const SettingsContext = createContext<Settings>({ channelsEnabled: true, socials: {}, watermark: DEFAULT_WATERMARK, referralEnabled: false, emergencyBanner: { enabled: false, text: "", color: "green" }, adCodes: DEFAULT_AD_CODES });

export function SettingsProvider({ children }: { children: ReactNode }) {
  // Defaults to enabled so the nav doesn't flicker the link away and back
  // on every load — it only ever hides once the real value (off) arrives.
  const [settings, setSettings] = useState<Settings>({ channelsEnabled: true, socials: {}, watermark: DEFAULT_WATERMARK, referralEnabled: false, emergencyBanner: { enabled: false, text: "", color: "green" }, adCodes: DEFAULT_AD_CODES });

  useEffect(() => {
    fetch("/api/settings")
      .then((res) => res.json())
      .then((data) =>
        setSettings({
          channelsEnabled: data.channelsEnabled ?? true,
          socials: data.socials ?? {},
          updatePopupEnabled: data.updatePopup?.enabled ?? false,
          updatePopupTitle: data.updatePopup?.title ?? "",
          updatePopupText: data.updatePopup?.text ?? "",
          updatePopupImage: data.updatePopup?.image ?? "",
          referralEnabled: data.referralEnabled ?? false,
          emergencyBanner: data.emergencyBanner ?? { enabled: false, text: "", color: "green" },
          adCodes: data.adCodes ?? DEFAULT_AD_CODES,
          watermark: {
            ...DEFAULT_WATERMARK,
            ...(data.watermark ?? {}),
          },
        })
      )
      .catch(() => {});
  }, []);

  return <SettingsContext.Provider value={settings}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  return useContext(SettingsContext);
}
