"use client";

import { useState } from "react";
import { MessageSquareText, Loader2, CheckCircle2 } from "lucide-react";

const KINDS = [
  { value: "bug", label: "Bug report", hint: "Something is broken or not playing" },
  { value: "feature", label: "Feature request", hint: "An idea for the site" },
  { value: "channel", label: "Channel request", hint: "You want a channel added" },
  { value: "other", label: "Other", hint: "Anything else" },
] as const;

type Kind = (typeof KINDS)[number]["value"];

export default function FeedbackPage() {
  const [kind, setKind] = useState<Kind>("bug");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  const valid = message.trim().length >= 3 && message.length <= 2000;

  async function submit() {
    if (!valid || status === "sending") return;
    setStatus("sending");
    setError("");
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, message: message.trim(), email: email.trim() }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || "Something went wrong.");
        setStatus("error");
        return;
      }
      setStatus("sent");
      setMessage("");
      setEmail("");
    } catch {
      setError("Network error — please try again.");
      setStatus("error");
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <h1 className="flex items-center gap-2 font-display text-2xl text-mist-100">
        <MessageSquareText size={22} className="text-ion-500" />
        Send feedback
      </h1>
      <p className="mt-2 text-sm text-mist-700">
        Report a bug, request a channel, or share an idea — your message goes
        straight to the ARENA LIVE team.
      </p>

      {status === "sent" ? (
        <div className="mt-8 flex flex-col items-center gap-3 rounded-xl border border-ion-800 bg-ion-950/30 p-8 text-center">
          <CheckCircle2 size={40} className="text-ion-500" />
          <p className="text-sm text-mist-100">Ticket received — thank you!</p>
          <button
            onClick={() => {
              setStatus("idle");
              setKind("bug");
            }}
            className="text-xs text-ion-500 underline-offset-2 hover:underline"
          >
            Send another
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {KINDS.map((k) => (
              <button
                key={k.value}
                onClick={() => setKind(k.value)}
                className={
                  "rounded-lg border px-3 py-2 text-left transition-colors " +
                  (kind === k.value
                    ? "border-ion-600 bg-ion-950/40"
                    : "border-void-700 bg-void-900 hover:border-void-600")
                }
              >
                <span className="block text-sm text-mist-100">{k.label}</span>
                <span className="block text-xs text-mist-700">{k.hint}</span>
              </button>
            ))}
          </div>

          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={2000}
            rows={6}
            placeholder="Describe your issue or request…"
            className="w-full resize-none rounded-lg border border-void-700 bg-void-900 px-3 py-2.5 text-sm text-mist-100 outline-none placeholder:text-mist-700 focus:border-ion-600"
          />
          <div className="flex justify-between text-xs text-mist-700">
            <span>{message.length}/2000</span>
          </div>

          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Your email (optional — for a reply)"
            className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2.5 text-sm text-mist-100 outline-none placeholder:text-mist-700 focus:border-ion-600"
          />

          {error && <p className="text-sm text-red-400">{error}</p>}

          <button
            onClick={submit}
            disabled={!valid || status === "sending"}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-ion-600 px-3 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {status === "sending" ? <Loader2 size={16} className="animate-spin" /> : null}
            Send ticket
          </button>
        </div>
      )}
    </div>
  );
}
