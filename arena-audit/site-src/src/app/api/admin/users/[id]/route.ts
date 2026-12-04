import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

const updateInput = z.object({
  isMuted: z.boolean().optional(),
  isAdmin: z.boolean().optional(),
  inviteMaxUses: z.number().int().positive().nullable().optional(),
  inviteExpiresAt: z.string().nullable().optional(),
  // Subscription tier. planExpiry null + plan premium = lifetime.
  plan: z.enum(["free", "premium"]).nullable().optional(),
  planExpiresAt: z.string().nullable().optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const { id } = await params;
    const parsed = updateInput.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid data." }, { status: 400 });
    }
    const m = parsed.data;

    // Don't let an admin strip their own admin access or mute themselves —
    // an easy way to accidentally lock everyone out of the admin panel.
    if (id === auth.session.userId && (m.isAdmin === false || m.isMuted === true)) {
      return NextResponse.json({ error: "You can't do that to your own account." }, { status: 400 });
    }

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const update: Record<string, unknown> = {};
    if (m.isMuted !== undefined) update.is_muted = m.isMuted;
    if (m.isAdmin !== undefined) update.is_admin = m.isAdmin;
    if (m.inviteMaxUses !== undefined) update.invite_max_uses = m.inviteMaxUses;
    if (m.inviteExpiresAt !== undefined) update.invite_expires_at = m.inviteExpiresAt || null;
    if (m.plan !== undefined) update.plan = m.plan ?? "free";
    if (m.planExpiresAt !== undefined) update.plan_expires_at = m.planExpiresAt || null;

    const { error } = await supabase.from("arena_live_users").update(update as never).eq("id", id);
    if (error) throw new Error("Could not update user.");

    return NextResponse.json({ ok: true });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
