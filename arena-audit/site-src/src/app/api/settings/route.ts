import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";

// Egress saver: settings change rarely — cache the payload for 60s.
let settingsCache: { at: number; body: unknown } | null = null;

export async function GET() {
  if (settingsCache && Date.now() - settingsCache.at < 60_000) {
    return NextResponse.json(settingsCache.body);
  }
  const supabase = getSupabaseServerClient();
  if (!supabase) return NextResponse.json({ channelsEnabled: true, socials: {}, referralEnabled: false });

  const { data } = await supabase
    .from("arena_live_settings")
    .select("key, value")
    .in("key", ["channels_enabled", "social_x_url", "social_youtube_url", "social_discord_url", "social_telegram_url", "social_instagram_url", "update_popup_enabled", "update_popup_title", "update_popup_text", "update_popup_image", "player_watermark", "discord_config", "referral_enabled", "emergency_banner", "ad_codes"]);

  const rows = (data ?? []) as { key: string; value: string }[];
  const get = (k: string) => rows.find((r) => r.key === k)?.value ?? "";
  // Default to enabled when the row doesn't exist yet — the toggle only
  // needs to be touched to turn Channels OFF.
  const channelsEnabled = rows.some((r) => r.key === "channels_enabled") ? get("channels_enabled") === "true" : true;

  // Player watermark settings (JSON in one row; defaults when absent).
  let watermark = { enabled: true, side: "right", size: 56, opacity: 1, nudgeX: 0, nudgeY: 0, logoUrl: "" };
  try {
    const raw = get("player_watermark");
    if (raw) watermark = { ...watermark, ...JSON.parse(raw) };
  } catch {
    /* malformed row → defaults */
  }

  // Only set links are exposed — the footer renders one icon per entry.
  const socials: Record<string, string> = {};
  for (const [k, out] of [
    ["social_x_url", "x"],
    ["social_youtube_url", "youtube"],
    ["social_discord_url", "discord"],
    ["social_telegram_url", "telegram"],
    ["social_instagram_url", "instagram"],
  ] as const) {
    const v = get(k);
    if (v) socials[out] = v;
  }

  // Referral campaign flag — OFF until the admin flips it in the panel.
  const referralEnabled = get("referral_enabled") === "true";

  // Emergency banner (war/conflict/outage notice) — admin-toggled.
  let emergencyBanner = { enabled: false, text: "", color: "green" as "green" | "orange" };
  try {
    const raw = get("emergency_banner");
    if (raw) emergencyBanner = { ...emergencyBanner, ...JSON.parse(raw) };
  } catch { /* malformed → defaults */ }

  // Adsterra ad unit codes (raw snippets) — empty object when unset.
  let adCodes: Record<string, string> = {};
  try {
    const raw = get("ad_codes");
    if (raw) adCodes = JSON.parse(raw) as Record<string, string>;
  } catch { /* malformed → defaults */ }

  // App-update popup (admin-toggled). Only exposed when enabled.
  const updatePopup = {
    enabled: get("update_popup_enabled") === "true",
    title: get("update_popup_title") || "New Version Available",
    text: get("update_popup_text") || "A new version of the Arena Live app is out. Please update for the best experience.",
    image: get("update_popup_image") || "",
  };

  const payload = { channelsEnabled, socials, watermark, referralEnabled, emergencyBanner, adCodes, updatePopup };
  settingsCache = { at: Date.now(), body: payload };
  return NextResponse.json(payload);
}
