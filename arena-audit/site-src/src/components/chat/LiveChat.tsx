"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Send, MessageCircle, X, Flag } from "lucide-react";
import { Card, Spinner, Button } from "@/components/ui/Primitives";
import { useAuth } from "@/lib/auth/AuthContext";

const POLL_INTERVAL_MS = 3000;
const MAX_MESSAGE_LENGTH = 300;
const QUICK_REACTS = ["🔥", "😂", "😮", "👏", "⚽"];

interface ChatMessage {
  id: string;
  user_id: string | null;
  display_name: string | null;
  message: string;
  created_at: string;
}

export function LiveChat({ matchId }: { matchId: string }) {
  const { user } = useAuth();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reported, setReported] = useState<Set<string>>(new Set());

  const listRef = useRef<HTMLDivElement | null>(null);
  const lastTimestampRef = useRef<string | null>(null);
  const failCount = useRef(0);

  // Poll for new messages. A chat box for a live match doesn't need
  // websockets/Realtime infra — a few requests a second is plenty and keeps
  // this working the same everywhere this app runs (including Cloudflare
  // Workers, without extra bindings).
  useEffect(() => {
    let cancelled = false;

    async function poll() {
      const url = lastTimestampRef.current
        ? `/api/matches/${matchId}/chat?since=${encodeURIComponent(lastTimestampRef.current)}`
        : `/api/matches/${matchId}/chat`;
      try {
        const res = await fetch(url);
        if (!res.ok || cancelled) {
          // A rejected `since` (e.g. clock skew / deleted rows) would poll
          // forever with the same broken cursor — reset it and re-sync fresh.
          failCount.current += 1;
          if (failCount.current >= 3) {
            lastTimestampRef.current = null;
            failCount.current = 0;
          }
          return;
        }
        failCount.current = 0;
        const body = await res.json();
        const incoming: ChatMessage[] = body.messages ?? [];
        if (incoming.length > 0) {
          lastTimestampRef.current = incoming[incoming.length - 1].created_at;
          setMessages((prev) => [...prev, ...incoming]);
        }
      } catch {
        // Silently skip a failed poll — it'll just retry next tick.
      } finally {
        if (!cancelled) setLoaded(true);
      }
    }

    poll();
    const interval = setInterval(poll, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [matchId]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages]);

  async function sendText(text: string) {
    if (!text || sending) return;

    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/matches/${matchId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });

      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Could not send message.");

      lastTimestampRef.current = body.message.created_at;
      setMessages((prev) => [...prev, body.message]);
      setDraft("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send message.");
    } finally {
      setSending(false);
    }
  }

  async function removeMessage(id: string) {
    // Optimistic — admins delete messages to clean up chat quickly, no
    // need to wait on a round trip before it disappears for them.
    setMessages((prev) => prev.filter((m) => m.id !== id));
    try {
      await fetch(`/api/admin/chat/${id}`, { method: "DELETE" });
    } catch {
      // If it failed, the next poll cycle won't bring it back (messages
      // only append), but a page refresh would show it again — acceptable
      // for a best-effort moderation action.
    }
  }

  async function reportMessage(id: string) {
    if (reported.has(id)) return;
    const reason = window.prompt("Why are you reporting this message? (spam, abuse, hate, illegal, other)", "spam");
    if (reason === null) return;
    const normalized = ["spam", "abuse", "hate", "illegal"].includes(reason.trim().toLowerCase()) ? reason.trim().toLowerCase() : "other";
    setReported((prev) => new Set(prev).add(id));
    try {
      const res = await fetch("/api/chat/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId: id, reason: normalized }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error ?? "Could not send report.");
      }
    } catch {
      setError("Could not send report.");
    }
  }

  return (
    <Card className="flex h-[520px] flex-col p-0 overflow-hidden">
      <div className="flex items-center gap-2 border-b border-void-700 px-4 py-3">
        <MessageCircle size={15} className="text-mist-700" />
        <p className="text-sm font-medium text-mist-100">Live Chat</p>
      </div>

      <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {!loaded && (
          <div className="flex h-full items-center justify-center">
            <Spinner />
          </div>
        )}
        {loaded && messages.length === 0 && (
          <p className="mt-4 text-center text-xs text-mist-700">No messages yet — say something.</p>
        )}
        {messages.map((m) => (
          <div key={m.id} className="group flex items-start justify-between gap-2 text-sm">
            <p className="min-w-0">
              <span className="text-xs font-medium text-ion-500">{m.display_name || "Member"}</span>{" "}
              <span className="break-words text-mist-300">{m.message}</span>
            </p>
            {user && !user.isAdmin && m.user_id !== user.id && (
              <button
                onClick={() => reportMessage(m.id)}
                disabled={reported.has(m.id)}
                className={`shrink-0 transition-opacity ${
                  reported.has(m.id) ? "text-signal-red opacity-100" : "text-mist-700 opacity-50 md:opacity-0 hover:text-signal-red group-hover:opacity-100 focus:opacity-100"
                }`}
                aria-label={reported.has(m.id) ? "Reported" : "Report message"}
                title={reported.has(m.id) ? "Reported" : "Report message"}
              >
                <Flag size={12} />
              </button>
            )}
            {user?.isAdmin && (
              <button
                onClick={() => removeMessage(m.id)}
                className="shrink-0 text-mist-700 opacity-0 transition-opacity hover:text-signal-red group-hover:opacity-100"
                aria-label="Delete message"
              >
                <X size={13} />
              </button>
            )}
          </div>
        ))}
      </div>

      <div className="border-t border-void-700 p-3">
        {!user ? (
          <div className="flex items-center justify-center">
            <Link href="/signin">
              <Button>Sign in to chat</Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center gap-1">
              {QUICK_REACTS.map((emoji) => (
                <button
                  key={emoji}
                  onClick={() => sendText(emoji)}
                  disabled={sending}
                  className="rounded-md px-1.5 py-0.5 text-base hover:bg-void-800 disabled:opacity-40"
                >
                  {emoji}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value.slice(0, MAX_MESSAGE_LENGTH))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendText(draft.trim());
                  }
                }}
                placeholder="Say something…"
                disabled={sending}
                className="flex-1 rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700 disabled:opacity-60"
              />
              <button
                onClick={() => sendText(draft.trim())}
                disabled={sending || !draft.trim()}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ion-500 text-void-950 transition-opacity disabled:opacity-40"
              >
                <Send size={15} />
              </button>
            </div>
            {error && <p className="text-xs text-signal-red">{error}</p>}
          </div>
        )}
      </div>
    </Card>
  );
}
