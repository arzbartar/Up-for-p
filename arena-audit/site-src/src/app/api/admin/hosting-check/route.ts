import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Self-diagnosis for the Telegram hosting chain, so the admin panel can say
// exactly which link is broken instead of showing a raw Cloudflare error
// page:
//   1. env   — AWSL_BASE_URL / AWSL_API_TOKEN present?
//   2. worker— is the storage worker reachable, and does it expose
//              /api/upload/url (i.e. is the NEW bundle pasted)?
//   3. db    — does the arena_live_videos table exist?

type Check = { name: string; ok: boolean; detail: string };

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (auth.error) return auth.error;

  const checks: Check[] = [];
  const base = process.env.AWSL_BASE_URL;
  const token = process.env.AWSL_API_TOKEN;

  checks.push({
    name: "env: AWSL_BASE_URL",
    ok: Boolean(base),
    detail: base ? base : "missing — set it in Cloudflare → site worker → Variables and Secrets",
  });
  checks.push({
    name: "env: AWSL_API_TOKEN",
    ok: Boolean(token),
    detail: token ? `set (${token.length} chars)` : "missing — must equal the storage worker's API_TOKEN",
  });

  if (base) {
    // Reachability + does the new endpoint exist?
    try {
      const res = await fetch(`${base}/openapi.json`, { signal: AbortSignal.timeout(15_000) });
      const text = await res.text();
      const isJson = text.trim().startsWith("{");
      checks.push({
        name: "worker: reachable",
        ok: res.ok && isJson,
        detail: `HTTP ${res.status}, content-type ${res.headers.get("content-type") ?? "?"}`,
      });
      const hasUploadUrl = isJson && text.includes("/api/upload/url");
      checks.push({
        name: "worker: /api/upload/url present",
        ok: hasUploadUrl,
        detail: hasUploadUrl
          ? "yes — new bundle is deployed"
          : "NO — paste the latest awsl bundle into the worker and Deploy",
      });
    } catch (err) {
      checks.push({
        name: "worker: reachable",
        ok: false,
        detail: err instanceof Error ? err.message : "fetch failed",
      });
    }
  }

  const supabase = getSupabaseServerClient();
  if (!supabase) {
    checks.push({ name: "db: supabase client", ok: false, detail: "not configured (SUPABASE_URL / SERVICE_ROLE_KEY)" });
  } else {
    const { error } = await supabase.from("arena_live_videos").select("id").limit(1);
    checks.push({
      name: "db: arena_live_videos table",
      ok: !error,
      detail: error ? error.message : "ok",
    });
  }

  return NextResponse.json({ ok: checks.every((c) => c.ok), checks });
}
