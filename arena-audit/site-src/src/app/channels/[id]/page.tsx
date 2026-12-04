import { notFound } from "next/navigation";
import ChannelDetailClient from "./ChannelDetailClient";
import { getChannelIdentity } from "@/lib/data/channelDetail";

// Server component: seeds the channel identity into the SSR HTML (h1 +
// visible channel info) so Googlebot sees real content — the previous
// client-fetched page rendered only a skeleton and was flagged Soft 404
// by Search Console. Playback stays client-side (auth-gated API).
export const dynamic = "force-dynamic";

export default async function ChannelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const identity = await getChannelIdentity(id);
  if (!identity) notFound(); // inactive/unknown → real 404, kills soft-404s
  return <ChannelDetailClient params={params} initialChannel={identity} />;
}
