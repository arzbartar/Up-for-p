import { NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Cached in arena_live_fd_cache (payload = { url }, fetched_at for TTL).
const CACHE_KEY = "donofa:donate_url:v1";
const TTL_SECONDS = 10 * 60; // the link rarely changes — 10 min is plenty

interface GoalResource {
  meta?: { product_link?: string | null };
}

function normalizeUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

async function readCache(): Promise<string | null> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return null;
  const { data } = await supabase
    .from("arena_live_fd_cache")
    .select("payload, fetched_at")
    .eq("cache_key", CACHE_KEY)
    .maybeSingle();
  const row = data as { payload: { url?: string } | null; fetched_at: string } | null;
  if (!row?.payload?.url) return null;
  if (Date.now() - new Date(row.fetched_at).getTime() > TTL_SECONDS * 1000) return null;
  return row.payload.url;
}

async function writeCache(url: string): Promise<void> {
  const supabase = getSupabaseServerClient();
  if (!supabase) return;
  await supabase
    .from("arena_live_fd_cache")
    .upsert(
      { cache_key: CACHE_KEY, payload: { url }, fetched_at: new Date().toISOString() } as never,
      { onConflict: "cache_key" }
    );
}

// GET /api/donate/link
// Resolves the site's Donofa donation link. Priority:
//   1. DONATE_URL env (manual override — always wins)
//   2. Donofa default goal's product_link (via the API, cached in Supabase)
// Returns { url: string | null } — null means "show the fallback card".
export async function GET() {
  const manual = normalizeUrl(process.env.DONATE_URL);
  if (manual) return NextResponse.json({ url: manual });

  const cached = await readCache();
  if (cached) return NextResponse.json({ url: cached });

  const key = process.env.DONOFA_API_KEY;
  if (!key) return NextResponse.json({ url: null });

  try {
    const base = process.env.DONOFA_API_BASE?.replace(/\/$/, "") || "https://api.donofa.ir";
    const res = await fetch(`${base}/api/v2/goals/default`, {
      headers: { Authorization: `Api ${key}`, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`Donofa responded ${res.status}`);
    const goal = (await res.json()) as GoalResource;
    const url = normalizeUrl(goal.meta?.product_link);
    if (url) await writeCache(url);
    return NextResponse.json({ url });
  } catch (err) {
    console.warn("[donate] Donofa link fetch failed:", err instanceof Error ? err.message : err);
    return NextResponse.json({ url: null });
  }
}
