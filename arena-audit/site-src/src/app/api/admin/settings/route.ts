import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";
import { isUrlish } from "@/lib/utils/mediaUrl";

// Social profile links — stored as plain rows in arena_live_settings so no
// schema change is needed. Empty value = remove the row (icon disappears).
const SOCIAL_KEYS = ["social_x_url", "social_youtube_url", "social_discord_url", "social_telegram_url", "social_instagram_url"] as const;

async function loadFlag(supabase: NonNullable<ReturnType<typeof getSupabaseServerClient>>, key: string) {
  const { data } = await supabase.from("arena_live_settings").select("value").eq("key", key).maybeSingle();
  return (data as { value: string } | null)?.value === "true";
}

async function loadSocials(supabase: NonNullable<ReturnType<typeof getSupabaseServerClient>>) {
  const { data } = await supabase
    .from("arena_live_settings")
    .select("key, value")
    .in("key", [...SOCIAL_KEYS]);
  const rows = (data ?? []) as { key: string; value: string }[];
  const get = (k: string) => rows.find((r) => r.key === k)?.value ?? "";
  return { x: get("social_x_url"), youtube: get("social_youtube_url"), discord: get("social_discord_url"), telegram: get("social_telegram_url"), instagram: get("social_instagram_url") };
}

function safeUrl(raw: string): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

// Discord bot config — JSON in one settings row. The bot TOKEN is never
// stored here: it's a Cloudflare secret on the discord-bot Worker. This row
// only carries what the admin edits (ids, ping mode, templates, toggles).
const DISCORD_DEFAULTS = {
  enabled: false,
  guildId: "",
  channelId: "",
  pingMode: "role" as "role" | "everyone" | "none",
  pingRoleId: "",
  minutesBefore: 15,
  announceLive: true,
  messageTemplate: "",
  liveTemplate: "",
  chatBridge: false,
  chatWebhookUrl: "",
  chatChannelId: "",
  feedbackWebhookUrl: "",
};

async function loadDiscordConfig(supabase: NonNullable<ReturnType<typeof getSupabaseServerClient>>) {
  const { data } = await supabase
    .from("arena_live_settings")
    .select("value")
    .eq("key", "discord_config")
    .maybeSingle();
  const row = data as { value: string } | null;
  try {
    return { ...DISCORD_DEFAULTS, ...JSON.parse(row?.value ?? "{}") };
  } catch {
    return DISCORD_DEFAULTS;
  }
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const supabase = getSupabaseServerClient();
    if (!supabase)
      return NextResponse.json({ channelsEnabled: true, socials: { x: "", youtube: "", discord: "", telegram: "", instagram: "" } });

    const { data } = await supabase.from("arena_live_settings").select("key, value").eq("key", "channels_enabled").maybeSingle();
    const row = data as { key: string; value: string } | null;

    const popupRaw = async (k: string) => {
      const { data: d } = await supabase.from("arena_live_settings").select("value").eq("key", k).maybeSingle();
      return ((d as { value: string } | null)?.value ?? "");
    };
    const updatePopup = {
      enabled: (await popupRaw("update_popup_enabled")) === "true",
      title: (await popupRaw("update_popup_title")) || "New Version Available",
      text: (await popupRaw("update_popup_text")) || "A new version of the Arena Live app is out. Please update for the best experience.",
      image: (await popupRaw("update_popup_image")) || "",
    };
    return NextResponse.json({
      channelsEnabled: row ? row.value === "true" : true,
      socials: await loadSocials(supabase),
      discord: await loadDiscordConfig(supabase),
      referralEnabled: await loadFlag(supabase, "referral_enabled"),
      updatePopup,
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

const settingsInput = z.object({
  channelsEnabled: z.boolean().optional(),
  referralEnabled: z.boolean().optional(),
  emergencyBanner: z
    .object({
      enabled: z.boolean(),
      text: z.string().max(300),
      color: z.enum(["green", "orange"]).optional(),
    })
    .optional(),
  socials: z
    .object({
      x: z.string().optional(),
      youtube: z.string().optional(),
      discord: z.string().optional(),
      telegram: z.string().optional(),
      instagram: z.string().optional(),
    })
    .optional(),
  updatePopup: z
    .object({
      enabled: z.boolean(),
      title: z.string().max(80),
      text: z.string().max(500),
      image: z.string().refine((v) => v === "" || isUrlish(v)),
    })
    .optional(),
  // Adsterra ad unit codes (raw snippets) per slot. Accepts both shapes.
  adCodes: z
    .object({
      socialBar: z.union([z.string().max(4000), z.object({ code: z.string().max(4000), enabled: z.boolean() })]).optional(),
      nativeBanner: z.union([z.string().max(4000), z.object({ code: z.string().max(4000), enabled: z.boolean() })]).optional(),
      banner728: z.union([z.string().max(4000), z.object({ code: z.string().max(4000), enabled: z.boolean() })]).optional(),
      banner320: z.union([z.string().max(4000), z.object({ code: z.string().max(4000), enabled: z.boolean() })]).optional(),
      banner300: z.union([z.string().max(4000), z.object({ code: z.string().max(4000), enabled: z.boolean() })]).optional(),
    })
    .optional(),
  watermark: z
    .object({
      enabled: z.boolean(),
      side: z.enum(["left", "right"]),
      size: z.number().int().min(24).max(200),
      opacity: z.number().min(0.1).max(1),
      nudgeX: z.number().min(-50).max(50),
      nudgeY: z.number().min(-50).max(50),
      logoUrl: z.string().refine((v) => v === "" || isUrlish(v)),
    })
    .optional(),
  discord: z
    .object({
      enabled: z.boolean(),
      guildId: z.string().max(40),
      channelId: z.string().min(1).max(40),
      pingMode: z.enum(["role", "everyone", "none"]),
      pingRoleId: z.string().max(40),
      minutesBefore: z.number().int().min(1).max(120),
      announceLive: z.boolean(),
      messageTemplate: z.string().max(1500),
      liveTemplate: z.string().max(1500),
      chatBridge: z.boolean(),
      chatWebhookUrl: z.string().refine((v) => v === "" || isUrlish(v)),
      chatChannelId: z.string().max(40),
      feedbackWebhookUrl: z.string().refine((v) => v === "" || isUrlish(v)),
    })
    .optional(),
});

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const parsed = settingsInput.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Invalid settings." }, { status: 400 });

    if (parsed.data.channelsEnabled !== undefined) {
      const { error } = await supabase
        .from("arena_live_settings")
        .upsert({ key: "channels_enabled", value: String(parsed.data.channelsEnabled) } as never);
      if (error) throw new Error("Could not save setting.");
    }

    if (parsed.data.socials) {
      const map: Record<string, string | null> = {
        social_x_url: safeUrl(parsed.data.socials.x ?? ""),
        social_youtube_url: safeUrl(parsed.data.socials.youtube ?? ""),
        social_discord_url: safeUrl(parsed.data.socials.discord ?? ""),
        social_telegram_url: safeUrl(parsed.data.socials.telegram ?? ""),
        social_instagram_url: safeUrl(parsed.data.socials.instagram ?? ""),
      };
      for (const [key, value] of Object.entries(map)) {
        if (value === null) {
          // Empty input = remove the link entirely.
          await supabase.from("arena_live_settings").delete().eq("key", key);
        } else {
          await supabase.from("arena_live_settings").upsert({ key, value } as never);
        }
      }
    }

    if (parsed.data.updatePopup) {
      const rows: [string, string][] = [
        ["update_popup_enabled", String(parsed.data.updatePopup.enabled)],
        ["update_popup_title", parsed.data.updatePopup.title],
        ["update_popup_text", parsed.data.updatePopup.text],
        ["update_popup_image", parsed.data.updatePopup.image],
      ];
      for (const [key, value] of rows) {
        const { error } = await supabase.from("arena_live_settings").upsert({ key, value } as never);
        if (error) throw new Error("Could not save setting.");
      }
    }

    if (parsed.data.referralEnabled !== undefined) {
      const { error } = await supabase
        .from("arena_live_settings")
        .upsert({ key: "referral_enabled", value: String(parsed.data.referralEnabled) } as never);
      if (error) throw new Error("Could not save setting.");
    }

    if (parsed.data.emergencyBanner) {
      const { error } = await supabase
        .from("arena_live_settings")
        .upsert({ key: "emergency_banner", value: JSON.stringify(parsed.data.emergencyBanner) } as never);
      if (error) throw new Error("Could not save setting.");
    }

    if (parsed.data.watermark) {
      const { error } = await supabase
        .from("arena_live_settings")
        .upsert({ key: "player_watermark", value: JSON.stringify(parsed.data.watermark) } as never);
      if (error) throw new Error("Could not save setting.");
    }

    if (parsed.data.adCodes) {
      // Normalize to the entry shape {code, enabled}; drop entries with no
      // code entirely. Legacy plain strings from the admin textarea are
      // wrapped as enabled entries so old data keeps rendering.
      const cleaned = Object.fromEntries(
        Object.entries(parsed.data.adCodes)
          .map(([k, v]) => {
            const entry = typeof v === "string" ? { code: v, enabled: true } : { code: v?.code ?? "", enabled: v?.enabled !== false };
            return [k, { code: (entry.code || "").trim(), enabled: entry.enabled }] as const;
          })
          .filter(([, e]) => e.code)
      );
      await supabase
        .from("arena_live_settings")
        .upsert({ key: "ad_codes", value: JSON.stringify(cleaned) } as never);
    }

    if (parsed.data.discord) {
      const { error } = await supabase
        .from("arena_live_settings")
        .upsert({ key: "discord_config", value: JSON.stringify(parsed.data.discord) } as never);
      if (error) throw new Error("Could not save setting.");
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
