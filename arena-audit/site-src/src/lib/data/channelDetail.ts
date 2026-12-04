import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Server-side channel identity fetch for the channel page (SEO): the
 * rendered HTML must contain the channel name/category and a real h1, or
 * Google flags the page as a Soft 404 (same lesson as /matches —
 * client-fetched pages have empty SSR HTML). Playback data (streams,
 * auth-gated) still loads client-side via /api/channels/[id].
 */
export async function getChannelIdentity(
  id: string
): Promise<{ name: string; category: string; logo_url: string | null } | null> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("arena_live_channels")
    .select("name, category, logo_url")
    .eq("id", id)
    .eq("is_active", true)
    .maybeSingle();
  return (data as { name: string; category: string; logo_url: string | null } | null) ?? null;
}
