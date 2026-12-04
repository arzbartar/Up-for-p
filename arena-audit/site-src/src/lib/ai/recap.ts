import "server-only";
import { aiComplete, extractJson } from "@/lib/ai/client";

// AI recap generation — turns the data-worker's FotMob detail (score, goals,
// stats, xG, h2h) into the site's standard SEO recap template. English only,
// honest content only: no invented facts, no stream-availability claims,
// no third-party panel names. Every field is validated before use; any
// failure returns null and the caller keeps the rule-based text.

export interface RecapInput {
  homeTeam: string;
  awayTeam: string;
  homeGoals: number;
  awayGoals: number;
  competition: string | null;
  kickoffAt: string | null;
  venue: string | null;
  venueCity: string | null;
  venueCapacity: number | null;
  referee: string | null;
  attendance: number | null;
  events: { type: string; side: "home" | "away"; player: string; playerOut: string | null; minute: number | null }[];
  topStats: { name: string; home: string | number; away: string | number }[];
  xg: { home: number | string | null; away: number | string | null } | null;
  h2hSummary: [number, number, number] | null;
  coaches: { home: string | null; away: string | null };
  topRated: { side: "home" | "away"; name: string; rating: number }[];
}

export interface AiRecap {
  recap: string;
  metaDescription: string;
  title?: string;
  model: string;
}

const SYSTEM = `You write full match reports for Arena Live, a football streaming and results website. Brand name: ARENA LIVE.

Output ONLY valid JSON {"recap": "...", "meta_description": "..."} — recap is long-form Markdown, EXACTLY this structure:

**<Headline: "<Home> <h>-<a> <Away>: <key storyline hook>" | <Competition> Report**

Intro paragraph (3-4 sentences): the result, venue + city, competition, the standout storyline (top scorer / missed penalty / comeback), attributed once via "According to **ARENA LIVE**".

**Key Moments:** — a bullet for EVERY notable event in chronological order, in this format:
- **<minute>' - <Player> (<EventType>):** one short sentence.
Event types: Goal (with a vivid but factual one-line description), MissedPenalty, Penalty (say "from the spot"), Card ("A booking for the <team> <position>"), Substitution ("<In> replaced <Out>"), VAR, RedCard. Use 45'+1 style for added time. Cover ALL provided events.

**<Best home player surname> and <Best away player surname> Shine:** (use the actual top-rated players; e.g. "Galeno and Toney Shine") — one paragraph per team citing the match ratings from the data and the team's xG / shots / possession numbers.

**Coaches:**
- **<Home team>:** <coach>
- **<Away team>:** <coach>

**Match Details:**
- **Competition:** <competition>
- **Venue:** <venue>, <city>
- **Referee:** <referee>
- **Attendance:** <attendance formatted with commas, or "Not available">

**Where to Watch:**
For international viewers, <Home> vs <Away> and every <competition> match are available live on **ARENA LIVE**. Subscribe now to watch football from anywhere in the world.

---
Match coverage on ARENA LIVE: Live scores, key moments, and in-depth match reports from every major league. Real-time stats, standings, and commentary — all in one place.

ARENA LIVE is available on the web and as a free app for iOS, Android, and Windows. Install the app for instant notifications and full match coverage.

Hard rules:
- English only. Factual journalism. Use ONLY the provided facts — never invent players, minutes, quotes, ratings or incidents. Skip a section gracefully only if its data is entirely absent.
- 500-700 words total. No third-party panels, IPTV, VPNs or piracy mentions.
- meta_description: ONE factual sentence, 140-160 characters, naming the teams, score and competition.`;

function buildPrompt(input: RecapInput): string {
  const lines: string[] = [];
  lines.push(`Match: ${input.homeTeam} ${input.homeGoals}-${input.awayGoals} ${input.awayTeam}`);
  if (input.competition) lines.push(`Competition: ${input.competition}`);
  if (input.kickoffAt) lines.push(`Date: ${input.kickoffAt.slice(0, 10)}`);
  if (input.venue) lines.push(`Venue: ${input.venue}${input.venueCity ? `, ${input.venueCity}` : ""}${input.venueCapacity ? ` (capacity ${input.venueCapacity.toLocaleString("en-US")})` : ""}`);
  if (input.referee) lines.push(`Referee: ${input.referee}`);
  if (input.attendance != null) lines.push(`Attendance: ${input.attendance.toLocaleString("en-US")}`);
  if (input.coaches.home || input.coaches.away) {
    lines.push(`Coaches: ${input.homeTeam}: ${input.coaches.home ?? "unknown"} | ${input.awayTeam}: ${input.coaches.away ?? "unknown"}`);
  }
  if (input.events.length) {
    lines.push("Timeline of events (chronological):");
    for (const e of input.events) {
      const team = e.side === "home" ? input.homeTeam : input.awayTeam;
      const out = e.playerOut ? `, replaced: ${e.playerOut}` : "";
      lines.push(`- ${e.minute != null ? e.minute + "'" : "?"} ${e.type} - ${e.player} (${team})${out}`);
    }
  }
  if (input.xg && input.xg.home != null && input.xg.away != null) {
    lines.push(`xG: ${input.homeTeam} ${input.xg.home} - ${input.xg.away} ${input.awayTeam}`);
  }
  if (input.topStats.length) {
    lines.push(
      "Key stats: " +
        input.topStats.map((s) => `${s.name}: ${s.home}-${s.away}`).join("; ")
    );
  }
  if (input.topRated.length) {
    lines.push(
      "Top rated players: " +
        input.topRated.map((p) => `${p.name} (${p.side === "home" ? input.homeTeam : input.awayTeam}) ${p.rating}`).join("; ")
    );
  }
  if (input.h2hSummary) {
    const [w, d, l] = input.h2hSummary;
    lines.push(`Head-to-head (${input.homeTeam} perspective): ${w}W ${d}D ${l}L`);
  }
  lines.push("Write the JSON now.");
  return lines.join("\n");
}

export async function generateRecap(input: RecapInput): Promise<AiRecap | null> {
  const messages = [
    { role: "system" as const, content: SYSTEM },
    { role: "user" as const, content: buildPrompt(input) },
  ];
  // Long reasoning models can exhaust the budget or hit a transient error —
  // try twice before falling back.
  let res = await aiComplete(messages, { maxTokens: 16000 });
  if (!res) res = await aiComplete(messages, { maxTokens: 16000 });
  if (!res) return null;
  const parsed = extractJson<{ title?: string; recap?: string; meta_description?: string }>(res.text);
  if (!parsed?.recap || !parsed?.meta_description) return null;
  const recap = parsed.recap.trim().slice(0, 12000);
  const title = parsed.title?.trim().slice(0, 200) || "";
  const meta = parsed.meta_description.trim().slice(0, 175);
  if (recap.length < 200 || meta.length < 50) return null; // too short = junk output
  return { recap, metaDescription: meta, model: res.model, title };
}
