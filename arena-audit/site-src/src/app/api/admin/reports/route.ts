import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/utils/apiAuth";
import { getSupabaseServerClient } from "@/lib/supabase/server";
import { toSafeErrorResponse } from "@/lib/utils/errors";

interface ReportRow {
  id: string;
  reason: string | null;
  created_at: string;
  message: { id: string; match_id: string; user_id: string | null; display_name: string | null; message: string; created_at: string } | null;
  reporter: { username: string } | null;
}

interface ReportedMessage {
  messageId: string;
  matchId: string;
  authorId: string | null;
  authorName: string | null;
  message: string;
  sentAt: string;
  reportCount: number;
  reasons: string[];
  reporters: string[];
  lastReportedAt: string;
}

// Reports grouped per message, most-reported first.
export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;

    const supabase = getSupabaseServerClient();
    if (!supabase) return NextResponse.json({ reports: [] });

    const { data, error } = await supabase
      .from("arena_live_chat_reports")
      .select(
        "id, reason, created_at, message:arena_live_chat_messages!message_id(id, match_id, user_id, display_name, message, created_at), reporter:arena_live_users!reporter_id(username)"
      )
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw new Error("Could not load reports.");

    const grouped = new Map<string, ReportedMessage>();
    for (const r of (data ?? []) as unknown as ReportRow[]) {
      if (!r.message) continue;
      const g = grouped.get(r.message.id) ?? {
        messageId: r.message.id,
        matchId: r.message.match_id,
        authorId: r.message.user_id,
        authorName: r.message.display_name,
        message: r.message.message,
        sentAt: r.message.created_at,
        reportCount: 0,
        reasons: [],
        reporters: [],
        lastReportedAt: r.created_at,
      };
      g.reportCount += 1;
      if (r.reason && !g.reasons.includes(r.reason)) g.reasons.push(r.reason);
      if (r.reporter?.username) g.reporters.push(r.reporter.username);
      grouped.set(r.message.id, g);
    }

    const reports = [...grouped.values()].sort((a, b) => b.reportCount - a.reportCount || b.lastReportedAt.localeCompare(a.lastReportedAt));
    return NextResponse.json({ reports });
  } catch (err) {
    return toSafeErrorResponse(err);
  }
}
