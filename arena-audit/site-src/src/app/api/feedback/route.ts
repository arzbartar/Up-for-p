import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";
import { getSession } from "@/lib/utils/apiAuth";
import { clientIp, rateLimit } from "@/lib/utils/rateLimit";

const KINDS = ["bug", "feature", "channel", "other"] as const;

const schema = z.object({
  kind: z.enum(KINDS),
  message: z.string().trim().min(3).max(2000),
  email: z.union([z.string().trim().email().max(200), z.literal("")]).optional(),
});

const KIND_LABELS: Record<(typeof KINDS)[number], string> = {
  bug: "🐛 Bug report",
  feature: "💡 Feature request",
  channel: "📺 Channel request",
  other: "💬 Other",
};

// Public ticket endpoint: saves the feedback row and mirrors it to the
// admin's Discord channel via a dedicated webhook (feedbackWebhookUrl in
// discord_config). The webhook call is awaited with a timeout — see the
// chat-bridge lesson: post-response fetches get cancelled on Workers.
export async function POST(req: NextRequest) {
  try {
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "Please write a message (3-2000 characters)." }, { status: 400 });
    }

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Service unavailable." }, { status: 503 });

    // Per-client rate limit: 5 tickets per hour via the shared rate-limit
    // helper (Supabase RPC, in-memory fallback).
    const session = await getSession(req);
    const clientId = session?.userId ? `u:${session.userId}` : `a:${clientIp(req)}`;
    const rl = await rateLimit(`feedback:${clientId}`, 5, 60 * 60);
    if (!rl.allowed) {
      return NextResponse.json({ error: "Too many tickets — try again later." }, { status: 429 });
    }

    let displayName: string | null = null;
    let accountEmail: string | null = null;
    if (session?.userId) {
      const { data: prof } = await supabase
        .from("arena_live_users")
        .select("display_name, username, email")
        .eq("id", session.userId)
        .maybeSingle();
      const p = prof as { display_name: string | null; username: string; email: string | null } | null;
      displayName = p?.display_name || p?.username || null;
      accountEmail = p?.email || null;
    }

    const { data, error } = await supabase
      .from("arena_live_feedback")
      .insert({
        user_id: session?.userId ?? null,
        display_name: displayName,
        email: accountEmail ?? (parsed.data.email || null),
        kind: parsed.data.kind,
        message: parsed.data.message,
        client_key: clientId,
      } as never)
      .select("id, created_at")
      .single();
    if (error) throw new Error("Could not submit feedback.");

    await notifyDiscord(parsed.data.kind, displayName ?? "Guest", accountEmail ?? parsed.data.email ?? "", parsed.data.message).catch(() => {});

    return NextResponse.json({ ok: true, id: (data as { id: string }).id });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}

async function notifyDiscord(kind: string, from: string, email: string, message: string) {
  const supabase = getSupabaseServerClient();
  if (!supabase) return;
  const { data } = await supabase
    .from("arena_live_settings")
    .select("value")
    .eq("key", "discord_config")
    .maybeSingle();
  const row = data as { value: string } | null;
  if (!row?.value) return;
  let cfg: { feedbackWebhookUrl?: string };
  try {
    cfg = JSON.parse(row.value);
  } catch {
    return;
  }
  if (!cfg.feedbackWebhookUrl) return;

  const label = KIND_LABELS[kind as keyof typeof KIND_LABELS] ?? "💬 Other";
  await fetch(cfg.feedbackWebhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      username: "ARENA LIVE Feedback",
      embeds: [
        {
          title: `🎫 ${label}`,
          description: message.slice(0, 1900),
          color: 0xf97316,
          fields: [
            { name: "From", value: from, inline: true },
            { name: "Email", value: email || "—", inline: true },
          ],
          timestamp: new Date().toISOString(),
        },
      ],
      allowed_mentions: { parse: [] },
    }),
    signal: AbortSignal.timeout(5000),
  });
}
