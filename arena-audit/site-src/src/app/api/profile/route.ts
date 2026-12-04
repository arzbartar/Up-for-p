import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser, clearSession } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

// Letters, numbers, spaces, underscores and hyphens only — keeps the name
// safe to render in chat and stops people pasting a whole message or link
// in as their "name".
const displayNameInput = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters.")
    .max(20, "Name must be 20 characters or fewer.")
    .regex(/^[\p{L}\p{N} _-]+$/u, "Only letters, numbers, spaces, - and _ are allowed."),
});

export async function PATCH(req: NextRequest) {
  try {
    const auth = await requireUser(req);
    if (auth.error) return auth.error;

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const parsed = displayNameInput.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid name." }, { status: 400 });
    }

    const { error } = await supabase
      .from("arena_live_users")
      .update({ display_name: parsed.data.displayName } as never)
      .eq("id", auth.session.userId);

    if (error) throw new Error("Could not save your name.");

    return NextResponse.json({ displayName: parsed.data.displayName });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

const deleteInput = z.object({
  // User must type their username to confirm, so a stray click or a
  // forged request without knowing it can't wipe an account.
  confirmUsername: z.string().trim().min(1),
});

// GDPR Art. 17 (right to erasure). Chat messages, follows, presence and
// reports cascade via foreign keys; people this user invited keep their
// accounts (invited_by is set to null).
export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireUser(req);
    if (auth.error) return auth.error;

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const parsed = deleteInput.safeParse(await req.json().catch(() => null));
    if (!parsed.success || parsed.data.confirmUsername.toLowerCase() !== auth.session.username.toLowerCase()) {
      return NextResponse.json({ error: "Type your username exactly to confirm." }, { status: 400 });
    }

    const { error } = await supabase.from("arena_live_users").delete().eq("id", auth.session.userId);
    if (error) throw new Error("Could not delete your account.");

    return clearSession(NextResponse.json({ ok: true }));
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
