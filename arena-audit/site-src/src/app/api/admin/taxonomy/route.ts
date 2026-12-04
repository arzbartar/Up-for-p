import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";
import { slugify } from "@/lib/utils/slug";

export const revalidate = 0;

// Canonical taxonomy dictionary API. GET is open (the admin form needs it
// after login anyway, and it's just names); writes require admin.
// Auto-creates on first use: when the admin form submits a name that's not
// in the dictionary yet (e.g. an unknown cup team), ensureName() inserts it
// so the same name never forks into two spellings later.

type Row = { id: string; name: string; slug: string; sport_id: string | null; league_id: string | null };

export async function GET() {
  try {
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ sports: [], leagues: [], teams: [] });

    const [sports, leagues, teams] = await Promise.all([
      supabase.from("arena_live_sports").select("*").order("name"),
      supabase.from("arena_live_leagues").select("*").order("name"),
      supabase.from("arena_live_teams").select("*").order("name"),
    ]);

    return NextResponse.json({
      sports: sports.data ?? [],
      leagues: leagues.data ?? [],
      teams: teams.data ?? [],
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

const item = z.object({ name: z.string().min(1).max(80), sportId: z.string().uuid().nullable().optional(), leagueId: z.string().uuid().nullable().optional() });
const body = z.object({
  sport: item.optional(),
  league: item.optional(),
  team: item.optional(),
});

// Shared: find-or-create by slug. Returns the row's id.
async function ensureName(
  supabase: NonNullable<ReturnType<typeof getSupabaseServerClient>>,
  table: "arena_live_sports" | "arena_live_leagues" | "arena_live_teams",
  name: string,
  extra: { sport_id?: string | null; league_id?: string | null }
): Promise<string> {
  const slug = slugify(name);
  const { data: existing } = await supabase
    .from(table)
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  if (existing) return (existing as { id: string }).id;

  const insert: Record<string, unknown> = { name: name.trim(), slug };
  if (extra.sport_id) insert.sport_id = extra.sport_id;
  if (extra.league_id) insert.league_id = extra.league_id;
  const { data, error } = await supabase
    .from(table)
    .upsert(insert as never, { onConflict: "slug" })
    .select("id")
    .single();
  if (error || !data) throw new Error(`Could not save ${table}.`);
  return (data as { id: string }).id;
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const parsed = body.safeParse(await req.json());
    if (!parsed.success) return NextResponse.json({ error: "Invalid data." }, { status: 400 });
    const b = parsed.data;

    let sportId: string | null = null;
    let leagueId: string | null = null;
    if (b.sport) sportId = await ensureName(supabase, "arena_live_sports", b.sport.name, {});
    if (b.league) leagueId = await ensureName(supabase, "arena_live_leagues", b.league.name, { sport_id: sportId });
    if (b.team) await ensureName(supabase, "arena_live_teams", b.team.name, { league_id: leagueId ?? b.team.leagueId ?? null });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
