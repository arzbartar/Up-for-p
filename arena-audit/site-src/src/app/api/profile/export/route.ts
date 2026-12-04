import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

// GDPR Art. 15 / 20: download everything we store about you as JSON.
export async function GET(req: NextRequest) {
  try {
    const auth = await requireUser(req);
    if (auth.error) return auth.error;

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const uid = auth.session.userId;
    const [user, chat, follows, reports] = await Promise.all([
      supabase
        .from("arena_live_users")
        .select("id, username, display_name, email, invite_code, invited_by, is_admin, is_muted, invite_max_uses, invite_expires_at, created_at")
        .eq("id", uid)
        .maybeSingle(),
      supabase.from("arena_live_chat_messages").select("id, match_id, display_name, message, created_at").eq("user_id", uid).order("created_at"),
      supabase.from("arena_live_match_follows").select("match_id, created_at").eq("user_id", uid),
      supabase.from("arena_live_chat_reports").select("message_id, reason, created_at").eq("reporter_id", uid),
    ]);

    const body = {
      exportedAt: new Date().toISOString(),
      account: user.data ?? null,
      chatMessages: chat.data ?? [],
      follows: follows.data ?? [],
      reportsFiled: reports.data ?? [],
    };

    return new NextResponse(JSON.stringify(body, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="arena-live-${auth.session.username.replace(/[^a-zA-Z0-9_-]/g, "_")}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
