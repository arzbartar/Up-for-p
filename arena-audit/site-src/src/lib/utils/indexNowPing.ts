import { matchSlug } from "@/lib/utils/slug";

/**
 * Fire-and-forget IndexNow ping for match pages (Bing/Seznam/Yandex instant
 * indexing). Never throws — SEO nicety, must not break cron runs.
 *
 * SUBMIT MODE: single-URL pings (one GET per URL), NOT batch mode. Bing
 * explicitly warns against batch mode ("Avoid IndexNow Batch Mode...") and
 * silently rejects large urlList payloads — single pings are accepted instantly.
 * Pings run in parallel with a small concurrency cap + jitter so we stay polite.
 */
const PING_CONCURRENCY = 4;

async function pingSingle(key: string, url: string): Promise<number> {
  const qs = new URLSearchParams({ url, key, keyLocation: `https://arenalive.ir/${key}.txt` });
  const res = await fetch(`https://api.indexnow.org/indexnow?${qs.toString()}`, {
    method: "GET",
    signal: AbortSignal.timeout(10000),
  });
  return res.status;
}

export async function pingIndexNow(
  matches: Array<{ id: string; title: string; format?: string; home_team?: string | null; away_team?: string | null; kickoff_at?: string | null }>
): Promise<void> {
  try {
    matches = matches.filter((m) => m.id);
    const key = process.env.INDEXNOW_KEY || "e4fef50b8047068fc6967d16570e89a2";
    if (!key || !matches.length) return;
    const urls = matches.map((m) => {
      const slug = matchSlug({
        format: (m.format as "vs" | "event") || "vs",
        title: m.title,
        home_team: m.home_team ?? null,
        away_team: m.away_team ?? null,
        kickoff_at: m.kickoff_at ?? undefined,
      });
      return `https://arenalive.ir/matches/${m.id}/${slug}`;
    });
    // Bounded-concurrency single pings; a worker pool keeps the cron from
    // hammering indexnow.org while still avoiding batch mode.
    let ok = 0;
    let fail = 0;
    let idx = 0;
    const workers = Array.from({ length: Math.min(PING_CONCURRENCY, urls.length) }, async () => {
      while (idx < urls.length) {
        const u = urls[idx++];
        try {
          const st = await pingSingle(key, u);
          if (st >= 200 && st < 300) ok++;
          else fail++;
        } catch {
          fail++;
        }
      }
    });
    await Promise.all(workers);
    console.log(`[indexnow] single-ping ${urls.length} url(s): ${ok} ok, ${fail} failed`);
  } catch (e) {
    console.warn("[indexnow] ping failed:", e instanceof Error ? e.message : e);
  }
}
