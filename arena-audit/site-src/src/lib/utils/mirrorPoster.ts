import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Mirror an image URL to the Telegram host (storage worker) and return the
 * self-hosted /api/image/<fileId> URL. Same flow as /api/admin/images POST
 * but internal (cron) — no requireAdmin. Idempotent: keyed by URL hash, so
 * the same poster URL uploads exactly once ever.
 */
async function hashUrl(url: string): Promise<string> {
  const data = new TextEncoder().encode(url);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function mirrorPoster(url: string): Promise<string | null> {
  try {
    const supabase = getSupabaseServerClient();
    if (!supabase || !process.env.AWSL_BASE_URL || !process.env.AWSL_API_TOKEN) return null;

    const key = `tg_photo:${await hashUrl(url)}`;
    const { data: cachedRow } = await supabase
      .from("arena_live_fd_cache")
      .select("payload")
      .eq("cache_key", key)
      .maybeSingle();
    const cached = (cachedRow as { payload?: { file_id?: string } } | null)?.payload?.file_id;
    if (cached) return `/api/image/${cached}`;

    const up = await fetch(`${process.env.AWSL_BASE_URL}/api/upload/url`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Api-Token": process.env.AWSL_API_TOKEN },
      body: JSON.stringify({ url, media_type: "photo" }),
      signal: AbortSignal.timeout(60_000),
    });
    const raw = await up.text();
    let data: { success?: boolean; files?: { file_id: string }[]; error?: string };
    try {
      data = JSON.parse(raw);
    } catch {
      return null;
    }
    if (!data.success || !data.files?.[0]) return null;
    const fileId = data.files[0].file_id;
    await supabase.from("arena_live_fd_cache").upsert(
      { cache_key: key, payload: { file_id: fileId }, fetched_at: new Date().toISOString() } as never,
      { onConflict: "cache_key" }
    );
    return `/api/image/${fileId}`;
  } catch {
    return null;
  }
}
