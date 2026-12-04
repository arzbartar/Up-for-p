import { NextRequest, NextResponse } from "next/server";
import { toPlayableUrl } from "@/lib/utils/streamProxy";
import { getSession } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

// Egress saver: channel rows change only on admin writes — cache 5 min.
const channelCache = new Map<string, { at: number; row: Record<string, unknown> | null }>();

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    let cached = channelCache.get(id);
    if (!cached || Date.now() - cached.at > 300_000) {
      const { data, error } = await supabase
        .from("arena_live_channels")
        .select("id, name, category, logo_url, app_only, hls_url, hls_url_backup, hls_url_backup2, embed_code, embed_code_backup, embed_code_backup2")
        .eq("id", id)
        .eq("is_active", true)
        .maybeSingle();
      cached = { at: Date.now(), row: (data as Record<string, unknown> | null) ?? null };
      channelCache.set(id, cached);
      if (channelCache.size > 300) {
        for (const [k, v] of channelCache) if (Date.now() - v.at > 300_000) channelCache.delete(k);
      }
    }
    const data = cached.row;

    // Quality variants (master playlist system) — best first.
    let qualities: { label: string; url: string }[] = [];
    {
      const { data: q } = await supabase
        .from("arena_live_channel_qualities")
        .select("label, url, sort_order")
        .eq("channel_id", id)
        .order("sort_order", { ascending: true });
      qualities = ((q ?? []) as { label: string; url: string }[]).map((r) => ({ label: r.label, url: r.url }));
    }

    if (!data) return NextResponse.json({ error: "Channel not found." }, { status: 404 });

    const channel = data as {
      id: string;
      name: string;
      category: string;
      logo_url: string | null;
      hls_url: string | null;
      hls_url_backup: string | null;
      hls_url_backup2: string | null;
      embed_code: string | null;
      embed_code_backup: string | null;
      embed_code_backup2: string | null;
    };

    // Same gate as matches — signed-in membership is what unlocks playback.
    const session = await getSession(req);
    // 18+ channels are the PAID tier: only users with an active premium
    // plan can watch. Everyone else (including free signed-in users) sees
    // the channel card but gets the locked state.
    const locked = channel.category === "adult";
    let premium = false;
    if (locked && session) {
      const { data: u, error: planErr } = await supabase
        .from("arena_live_users")
        .select("plan, plan_expires_at")
        .eq("id", session.userId)
        .maybeSingle();
      if (planErr) console.error("[premium] plan lookup failed (missing columns? run the plan SQL):", planErr.message);
      const row = u as { plan: string | null; plan_expires_at: string | null } | null;
      const notExpired = !row?.plan_expires_at || new Date(row.plan_expires_at) > new Date();
      premium = row?.plan === "premium" && notExpired;
    }
    const canWatch = !locked && session !== null;
    const canWatchPremium = canWatch || premium;
    const { hls_url, hls_url_backup, hls_url_backup2, embed_code, embed_code_backup, embed_code_backup2, ...publicFields } = channel;

    // Same proxy path as v3-eu (the build that fixed wns.live): signed
    // /api/stream URLs via toPlayableUrl, browser UA everywhere.
    async function safeHls(raw: string | null): Promise<string | null> {
      try {
        return await toPlayableUrl(raw);
      } catch (err) {
        console.warn("[streams]", err instanceof Error ? err.message : err);
        return null;
      }
    }

    return NextResponse.json({
      ...publicFields,
      canWatch: canWatchPremium,
      locked,
      // Debug aid for the admin: confirms the premium lookup ran and what it saw.
      premiumActive: premium,
      signedIn: session !== null,
      streams: canWatchPremium
        ? {
            hlsUrl: await safeHls(hls_url),
            hlsUrlBackup: await safeHls(hls_url_backup),
            hlsUrlBackup2: await safeHls(hls_url_backup2),
            // Quality variants (master playlist): each entry is a signed
            // /api/stream link — upstream URLs never reach the client.
            qualities: await Promise.all(
              qualities.map(async (q) => ({ label: q.label, url: await safeHls(q.url) }))
            ).then((list) => list.filter((q) => q.url) as { label: string; url: string }[]),
            // Embeds pass through untouched — the iframe loads directly from
            // its host (e.g. the Vercel player), zero load on our server.
            embedCode: embed_code,
            embedCodeBackup: embed_code_backup,
            embedCodeBackup2: embed_code_backup2,
          }
        : null,
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
