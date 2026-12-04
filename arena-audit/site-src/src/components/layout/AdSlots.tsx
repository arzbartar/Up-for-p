"use client";

import { useEffect, useRef } from "react";
import { useSettings, adSlotCode } from "@/lib/settings/SettingsContext";

/**
 * Renders one raw ad snippet (Adsterra/Monetag/etc) inside a fixed slot.
 *
 * Why DOM injection instead of dangerouslySetInnerHTML: the snippets are
 * <script> tags (external loaders like czernik.org + atOptions config).
 * React's innerHTML does not execute <script> elements, so the ad would
 * never load. We re-create the nodes imperatively once per snippet.
 *
 * Accepts the settings value in either shape (plain string = legacy/active,
 * or {code, enabled} from the admin toggle). Disabled/empty → not rendered.
 */
export function AdSlot({ value, className, minHeight }: { value?: string | { code: string; enabled: boolean }; className?: string; minHeight?: number }) {
  const code = adSlotCode(value);
  const hostRef = useRef<HTMLDivElement>(null);
  const injectedRef = useRef<string>("");

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (!code || !code.includes("<")) { host.innerHTML = ""; injectedRef.current = ""; return; }
    if (injectedRef.current === code) return; // already injected this exact snippet
    injectedRef.current = code;
    host.innerHTML = "";
    const template = document.createElement("div");
    template.innerHTML = code;
    // Move children (including scripts) into the host so they execute.
    Array.from(template.childNodes).forEach((node) => {
      if (node.nodeName === "SCRIPT") {
        const old = node as HTMLScriptElement;
        const fresh = document.createElement("script");
        // Re-copy every attribute — the browser does not run scripts
        // inserted via innerHTML unless they are re-created.
        Array.from(old.attributes).forEach((a) => fresh.setAttribute(a.name, a.value));
        if (old.textContent && !old.src) fresh.textContent = old.textContent;
        host.appendChild(fresh);
      } else {
        host.appendChild(node.cloneNode(true));
      }
    });
  }, [code]);

  if (!code) return null;
  return <div ref={hostRef} className={className} style={minHeight ? { minHeight } : undefined} />;
}

/**
 * Social Bar — Adsterra's site-wide overlay unit. Rendered once in the
 * root layout; the snippet itself positions the widget on screen.
 */
export function SocialBar() {
  const { adCodes } = useSettings();
  return <AdSlot value={adCodes.socialBar} />;
}

/**
 * Top leaderboard banner: 728x90 on md+ screens, 320x50 on mobile.
 * Both snippets are always injected; CSS decides which container shows.
 */
export function TopBanner() {
  const { adCodes } = useSettings();
  const desktop = adSlotCode(adCodes.banner728);
  const mobile = adSlotCode(adCodes.banner320);
  if (!desktop && !mobile) return null;
  return (
    <div className="w-full flex justify-center py-2">
      {/* Mobile 320x50 */}
      {mobile && (
        <div className="md:hidden w-[320px]">
          <AdSlot value={mobile} minHeight={50} />
        </div>
      )}
      {/* Desktop 728x90 */}
      {desktop && (
        <div className="hidden md:block w-[728px]">
          <AdSlot value={desktop} minHeight={90} />
        </div>
      )}
    </div>
  );
}

/**
 * 300x250 medium rectangle — sidebar / between feed sections.
 */
export function RectangleBanner({ className }: { className?: string }) {
  const { adCodes } = useSettings();
  const code = adSlotCode(adCodes.banner300);
  if (!code) return null;
  return (
    <div className={`w-[300px] ${className ?? ""}`}>
      <AdSlot value={code} minHeight={250} />
    </div>
  );
}

/**
 * Native banner (content-style ads injected between feed items).
 */
export function NativeBanner({ className }: { className?: string }) {
  const { adCodes } = useSettings();
  return <AdSlot value={adCodes.nativeBanner} className={className} />;
}
