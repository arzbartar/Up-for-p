import type { Metadata } from "next";
import Link from "next/link";
import { Code2, Circle } from "lucide-react";
import { Card } from "@/components/ui/Primitives";
import { EmbedCodeBox } from "@/components/embed/EmbedCodeBox";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const revalidate = 60;

interface PublicEmbedRow {
  id: string;
  title: string;
  embed_code: string | null;
}

interface PublicEmbed {
  id: string;
  name: string;
  code: string;
}

async function getEmbeds(): Promise<PublicEmbed[]> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("arena_live_matches")
    .select("id, title, embed_code")
    .eq("public_embed", true)
    .not("embed_code", "is", null)
    .order("kickoff_at", { ascending: false })
    .limit(50);
  if (error) return [];

  return ((data ?? []) as PublicEmbedRow[])
    .map((r) => {
      const raw = (r.embed_code ?? "").trim();
      if (!raw) return null;
      // Normalize to the opaque /e/<id> snippet so visitors always receive the
      // un-tamperable player link, whatever the admin pasted in the dashboard.
      const srcMatch = raw.match(/src=["']([^"']+)["']/);
      const src = srcMatch ? srcMatch[1] : raw;
      const idMatch = src.match(/\/e\/([A-Za-z0-9]{6,20})/);
      if (!idMatch) return null;
      return {
        id: r.id,
        name: r.title,
        code: `<iframe src="https://1.arena-embed.ggff.net/e/${idMatch[1]}" allowfullscreen frameborder="0" referrerpolicy="origin"></iframe>`,
      };
    })
    .filter((e): e is PublicEmbed => e !== null);
}

export const metadata: Metadata = {
  title: "Live Stream Embeds — Arena Live",
  description:
    "Free live sports stream embed codes. Copy the iframe snippet and add the live player to your own website or blog.",
  alternates: { canonical: "/embeds" },
};

export default async function EmbedsPage() {
  const embeds = await getEmbeds();

  return (
    <div className="mx-auto max-w-3xl px-6 py-10 md:py-16 space-y-8">
      <header className="space-y-3">
        <div className="inline-flex items-center gap-2 rounded-full bg-void-800/60 px-3 py-1 text-[11px] font-medium uppercase tracking-wide text-signal-green">
          <Circle size={8} className="fill-signal-green text-signal-green" />
          Free embed player
        </div>
        <h1 className="font-display text-3xl text-mist-100">
          Live stream embed codes
        </h1>
        <p className="text-sm leading-relaxed text-mist-500">
          Copy any player below and paste the code into your website or blog.
          The player streams live sports, is free to use, and requires no API
          key — the code is all you need.
        </p>
      </header>

      {embeds.length === 0 ? (
        <Card className="text-center">
          <Code2 size={28} className="mx-auto mb-2 text-mist-700" />
          <p className="text-sm text-mist-400">
            No public embeds are available right now. Please check back later.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {embeds.map((e) => (
            <Card key={e.id} className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-medium text-mist-100">{e.name || "Live stream"}</h2>
                <span className="rounded-full bg-signal-green/15 px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wide text-signal-green">
                  Live
                </span>
              </div>
              <EmbedCodeBox code={e.code} />
            </Card>
          ))}
        </div>
      )}

      <p className="text-xs text-mist-700">
        Want your own player?{" "}
        <Link href="/" className="text-mist-400 underline hover:text-mist-200">
          Arena Live
        </Link>{" "}
        streams every match live.
      </p>
    </div>
  );
}
