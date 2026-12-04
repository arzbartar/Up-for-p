import type { Metadata } from "next";

function siteUrl() {
  return (process.env.NEXT_PUBLIC_SITE_URL || "https://arenalive.ir").replace(/\/$/, "");
}
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const revalidate = 3600;

// Watch page for a Telegram-hosted highlight clip: /video/[id].
// Its WHOLE purpose is being a proper watch page (the video IS the primary
// content) so Google's video indexer accepts it — the complaint from Search
// Console was "Video isn't on a watch page" for match pages where the video
// is a side element. VideoObject contentUrl points at /api/video/[id] on
// our own domain.

async function loadVideo(id: string) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("arena_live_videos")
    .select("id, slug, label, created_at, total_size")
    .eq("id", id)
    .maybeSingle();
  return data as { id: string; slug: string; label: string | null; created_at: string; total_size: number } | null;
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const v = await loadVideo(id);
  if (!v) return { title: "Video not found | Arena Live", robots: { index: false } };
  const title = v.label || "Match highlights";
  return {
    title: `${title} — Video Highlights | Arena Live`,
    description: `Watch ${title} on Arena Live. Free football highlights, streamed on arenalive.ir.`,
    alternates: { canonical: `/video/${id}` },
    openGraph: {
      title: `${title} — Video Highlights | Arena Live`,
      type: "video.other",
      url: `${siteUrl()}/video/${id}`,
      images: [{ url: `${siteUrl()}/og-image.png` }],
      videos: [{ url: `${siteUrl()}/api/video/${id}/video.mp4` }],
    },
  };
}

export default async function VideoWatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const v = await loadVideo(id);

  if (!v) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-16 text-center">
        <h1 className="font-display text-2xl text-mist-100">Video not found</h1>
        <p className="mt-2 text-sm text-mist-500">This clip may have been removed.</p>
      </div>
    );
  }

  const title = v.label || "Match highlights";
  const streamUrl = `${siteUrl()}/api/video/${id}/video.mp4`; // .mp4 suffix → media Content-Type for crawlers
  const videoJsonLd = {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: title,
    description: `${title} — football highlights on Arena Live.`,
    uploadDate: new Date(v.created_at).toISOString(),
    // Absolute URLs are REQUIRED by Google's video indexer — relative ones
    // made GSC reject these with "Video isn't on a watch page".
    contentUrl: streamUrl,
    embedUrl: `${siteUrl()}/video/${id}`,
    thumbnailUrl: [`${siteUrl()}/og-image.png`],
    mainEntityOfPage: { "@type": "WebPage", "@id": `${siteUrl()}/video/${id}` },
    publisher: { "@type": "Organization", name: "Arena Live", url: siteUrl() },
  };

  return (
    <div className="mx-auto max-w-4xl px-6 py-8 space-y-4">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(videoJsonLd).replace(/</g, "\\u003c") }} />
      <h1 className="font-display text-2xl text-mist-100">{title}</h1>
      <video
        controls
        playsInline
        preload="metadata"
        className="aspect-video w-full rounded-lg border border-void-700 bg-black"
      >
        <source src={streamUrl} type="video/mp4" />
        Your browser does not support video playback.
      </video>
      <p className="text-xs text-mist-700">
        Streamed on arenalive.ir · {Math.round(v.total_size / 1024 / 1024)} MB ·{" "}
        <a href="/archive" className="hover:text-mist-300 hover:underline">More highlights</a>
      </p>
    </div>
  );
}
