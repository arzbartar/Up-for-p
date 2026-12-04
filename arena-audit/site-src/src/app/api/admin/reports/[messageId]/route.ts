import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

// Dismiss all reports on a message (keeps the message). To remove the
// message itself use DELETE /api/admin/chat/[messageId]; its reports
// cascade away with it.
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ messageId: string }> }) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const { messageId } = await params;
    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const { error } = await supabase.from("arena_live_chat_reports").delete().eq("message_id", messageId);
    if (error) throw new Error("Could not dismiss reports.");

    return NextResponse.json({ ok: true });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
