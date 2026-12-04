import { NextRequest, NextResponse } from "next/server";

/**
 * IndexNow submission proxy (server-side, keeps batching simple).
 *
 * POST { urls: string[] } → forwards to api.indexnow.org with the shared key.
 * Used by cron jobs (autocreate/autostream) to ping Bing/Seznam/Yandex the
 * moment a match page is created or its stream is filled, so new pages get
 * crawled in minutes instead of days.
 *
 * Open only to cron via CRON_SECRET header/query, like the other cron APIs.
 */

const LIMIT = 100; // IndexNow max URLs per request

export async function POST(req: NextRequest) {
  const expected = process.env.CRON_SECRET || "";
  if (!expected) return NextResponse.json({ ok: false, error: "not configured" }, { status: 500 });
  const url = new URL(req.url);
  const given = req.headers.get("x-cron-secret") || url.searchParams.get("key") || "";
  if (given !== expected) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });

  const key = process.env.INDEXNOW_KEY || "e4fef50b8047068fc6967d16570e89a2";
  if (!key) return NextResponse.json({ ok: false, error: "INDEXNOW_KEY missing" }, { status: 500 });

  let urls: string[] = [];
  try {
    const body = (await req.json()) as { urls?: unknown };
    urls = Array.isArray(body.urls) ? body.urls.filter((u): u is string => typeof u === "string") : [];
  } catch {
    return NextResponse.json({ ok: false, error: "bad body" }, { status: 400 });
  }
  const host = "arenalive.ir";
  const valid = urls
    .map((u) => {
      try {
        const j = new URL(u, `https://${host}`);
        return j.host === host ? `https://${host}${j.pathname}${j.search}` : null;
      } catch {
        return null;
      }
    })
    .filter((u): u is string => !!u)
    .slice(0, LIMIT);
  if (!valid.length) return NextResponse.json({ ok: false, error: "no valid urls" }, { status: 400 });

  // Single-URL pings (Bing rejects batch mode); bounded concurrency.
  let ok = 0, fail = 0;
  let idx = 0;
  const workers = Array.from({ length: Math.min(4, valid.length) }, async () => {
    while (idx < valid.length) {
      const u = valid[idx++];
      try {
        const qs = new URLSearchParams({ url: u, key, keyLocation: `https://${host}/${key}.txt` });
        const res = await fetch(`https://api.indexnow.org/indexnow?${qs.toString()}`, {
          method: "GET",
          signal: AbortSignal.timeout(8000),
        });
        if (res.ok || res.status === 202) ok++;
        else fail++;
      } catch {
        fail++;
      }
    }
  });
  await Promise.all(workers);
  return NextResponse.json({ ok: fail === 0, submitted: valid.length, accepted: ok, failed: fail });

}
