import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Fixed-window rate limiter.
 *
 * Primary store is Supabase (the `arena_live_rate_limit` SQL function in
 * schema.sql), because Cloudflare Workers run many isolates and an
 * in-memory counter alone would be trivially bypassed. If the function is
 * missing or Supabase is down we fall back to a per-isolate in-memory
 * counter: weaker, but never blocks the site.
 */

const memory = new Map<string, { count: number; resetAt: number }>();

function memoryHit(key: string, limit: number, windowSeconds: number) {
  const now = Date.now();
  const entry = memory.get(key);
  if (!entry || entry.resetAt <= now) {
    memory.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    if (memory.size > 5000) {
      for (const [k, v] of memory) if (v.resetAt <= now) memory.delete(k);
    }
    return { allowed: true, retryAfter: 0 };
  }
  entry.count += 1;
  return {
    allowed: entry.count <= limit,
    retryAfter: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
  };
}

export function clientIp(req: NextRequest): string {
  return (
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

export async function rateLimit(
  key: string,
  limit: number,
  windowSeconds: number
): Promise<{ allowed: boolean; retryAfter: number }> {
  const supabase = getSupabaseServerClient();
  if (supabase) {
    try {
      const { data, error } = await supabase.rpc("arena_live_rate_limit" as never, {
        p_key: key,
        p_limit: limit,
        p_window_seconds: windowSeconds,
      } as never);
      if (!error && data !== null && data !== undefined) {
        const row = (Array.isArray(data) ? data[0] : data) as { allowed: boolean; retry_after: number } | undefined;
        if (row && typeof row.allowed === "boolean") {
          return { allowed: row.allowed, retryAfter: Number(row.retry_after) || 0 };
        }
      }
    } catch {
      // fall through to memory
    }
  }
  return memoryHit(key, limit, windowSeconds);
}

export function tooManyRequests(retryAfter: number, message = "Too many attempts. Please wait a moment and try again.") {
  return NextResponse.json(
    { error: message },
    { status: 429, headers: { "Retry-After": String(Math.max(1, retryAfter)) } }
  );
}
