import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

/**
 * Admin review of app crypto payments.
 * GET    /api/admin/app-payments            → pending + recent requests (with usernames)
 * POST   { id, action: "approve" | "reject" }
 * Approve → +3 months premium stacked on the user's plan (like referral reward).
 */

const bodySchema = z.object({
  id: z.string().uuid(),
  action: z.enum(["approve", "reject"]),
});

const MONTHS = Number(process.env.PREMIUM_PAYMENT_MONTHS || "3");

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });
    const { data } = await supabase
      .from("arena_live_payment_requests")
      .select("id, user_id, tx_ref, wallet, status, created_at, reviewed_at, arena_live_users(username)")
      .order("created_at", { ascending: false })
      .limit(50);
    return NextResponse.json({ requests: data ?? [] });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });
    const parsed = bodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

    const { id, action } = parsed.data;
    const { data: row } = await supabase
      .from("arena_live_payment_requests")
      .select("id, user_id, status")
      .eq("id", id)
      .maybeSingle();
    const r = row as { id: string; user_id: string; status: string } | null;
    if (!r) return NextResponse.json({ error: "Request not found." }, { status: 404 });
    if (r.status !== "pending") return NextResponse.json({ error: "Already reviewed." }, { status: 409 });

    if (action === "approve") {
      // Stack 3 months of premium on the user's plan.
      const { data: u } = await supabase
        .from("arena_live_users")
        .select("plan, plan_expires_at")
        .eq("id", r.user_id)
        .maybeSingle();
      const row = u as { plan: string | null; plan_expires_at: string | null } | null;
      const now = Date.now();
      const current = row?.plan_expires_at ? new Date(row.plan_expires_at).getTime() : 0;
      const expires = new Date(Math.max(now, current) + MONTHS * 30 * 24 * 60 * 60 * 1000).toISOString();
      await supabase
        .from("arena_live_users")
        .update({ plan: "premium", plan_expires_at: expires } as never)
        .eq("id", r.user_id);
    }
    await supabase
      .from("arena_live_payment_requests")
      .update({ status: action === "approve" ? "approved" : "rejected", reviewed_at: new Date().toISOString() } as never)
      .eq("id", id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
