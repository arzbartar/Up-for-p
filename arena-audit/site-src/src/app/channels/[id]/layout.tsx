import type { Metadata } from "next";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const base = (process.env.NEXT_PUBLIC_SITE_URL || "https://example.com").replace(/\/$/, "");
  const canonical = `${base}/channels/${id}`;
  const supabase = getSupabaseServerClient();
  if (!supabase) return { title: "Live Channel | Arena Live", alternates: { canonical } };

  const { data } = await supabase
    .from("arena_live_channels")
    .select("name, category, logo_url")
    .eq("id", id)
    .eq("is_active", true)
    .maybeSingle();

  const ch = data as { name: string; category: string; logo_url: string | null } | null;
  if (!ch) return { title: "Channel not found | Arena Live", robots: { index: false, follow: true } };

  const title = `${ch.name} Live Stream | Watch Online Free | Arena Live`;
  const description = `Watch ${ch.name} live online in HD on Arena Live. Free ${ch.category} channel streaming 24/7, works on mobile, desktop and smart TV.`;
  return {
    title,
    description,
    alternates: { canonical },
    robots: ch.category === "adult" ? { index: false, follow: false } : undefined,
    openGraph: { title, description, url: canonical, images: ch.logo_url ? [ch.logo_url] : undefined },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
