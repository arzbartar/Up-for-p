import "server-only";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export interface HeroSlide {
  id: string;
  image_url: string;
  link_url: string | null;
}

// Server-side slides fetch so the hero image lands in the initial HTML
// (LCP discovery) instead of appearing after a client-side fetch.
export async function listHeroSlides(section: "matches" | "channels"): Promise<HeroSlide[]> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("arena_live_slides")
    .select("id, image_url, link_url")
    .eq("is_active", true)
    .eq("section", section)
    .order("sort_order", { ascending: true })
    .limit(20);

  if (error) return [];
  return (data ?? []) as HeroSlide[];
}
