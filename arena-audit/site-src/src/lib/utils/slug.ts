export function slugify(text: string): string {
  // NFD + strip combining marks so European names keep their letters:
  // "Atlético" -> "atletico", "Bayern München" -> "bayern-munchen"
  // (instead of "atl-tico"). ß/ø/æ/ł etc. are mapped by hand since they
  // don't decompose.
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[øØ]/g, "o")
    .replace(/[æÆ]/g, "ae")
    .replace(/[łŁ]/g, "l")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "") || "match";
}

export function matchSlug(m: { format: "vs" | "event"; title: string; home_team: string | null; away_team: string | null; kickoff_at?: string }) {
  const base = slugify(m.format === "event" ? m.title : `${m.home_team ?? ""} vs ${m.away_team ?? ""}`);
  if (!m.kickoff_at) return base;
  // ISO date (YYYY-MM-DD) rather than locale-specific formatting — sorts
  // correctly, is unambiguous across regions, and matches how the JSON-LD
  // startDate is already formatted.
  const date = m.kickoff_at.slice(0, 10);
  return `${base}-${date}`;
}

/** Canonical, shareable URL for a match — id is the real key, the slug on
 * the end is cosmetic (for readability/SEO) and never used for lookups. */
export function matchUrl(m: { id: string; format: "vs" | "event"; title: string; home_team: string | null; away_team: string | null; kickoff_at?: string }) {
  return `/matches/${m.id}/${matchSlug(m)}`;
}

/** Landing page for a competition (league/cup), e.g. /competitions/premier-league */
export function competitionUrl(name: string) {
  return `/competitions/${slugify(name)}`;
}

/** Landing page for a team, e.g. /teams/real-madrid */
export function teamUrl(name: string) {
  return `/teams/${slugify(name)}`;
}
