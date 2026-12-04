import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";
import { rateLimit, tooManyRequests } from "@/lib/utils/rateLimit";

const reportInput = z.object({
  messageId: z.string().uuid(),
  reason: z.enum(["spam", "abuse", "hate", "illegal", "other"]).default("other"),
});

// Notice-and-action (EU DSA Art. 16): any signed-in user can flag a chat
// message; admins review them in /admin → Reports.
export async function POST(req: NextRequest) {
  try {
    const auth = await requireUser(req);
    if (auth.error) return auth.error;

    const rl = await rateLimit(`report:${auth.session.userId}`, 20, 60 * 60);
    if (!rl.allowed) return tooManyRequests(rl.retryAfter, "You've sent a lot of reports. Try again later.");

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Not configured." }, { status: 503 });

    const parsed = reportInput.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Invalid report." }, { status: 400 });

    const { error } = await supabase
      .from("arena_live_chat_reports")
      .upsert(
        { message_id: parsed.data.messageId, reporter_id: auth.session.userId, reason: parsed.data.reason } as never,
        { onConflict: "message_id,reporter_id", ignoreDuplicates: true }
      );
    if (error) throw new Error("Could not send report.");

    return NextResponse.json({ ok: true });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
