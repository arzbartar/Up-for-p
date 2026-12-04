"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { clsx } from "clsx";
import { Card, Button } from "@/components/ui/Primitives";
import { useAuth } from "@/lib/auth/AuthContext";

const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  invalid_state: "That sign-in link expired — please try again.",
  email_not_verified: "Your Google email isn't verified — verify it with Google first.",
  not_configured: "Google sign-in isn't set up yet.",
};

export default function SignInPage() {
  const router = useRouter();
  const { refresh } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Read ?error= from a failed Google OAuth redirect. Plain window access
  // instead of useSearchParams so this page can stay statically rendered
  // without a Suspense boundary.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("error");
    if (code) setError(GOOGLE_ERROR_MESSAGES[code] ?? "Google sign-in didn't work — please try again.");
    // Referral link: /signin?invite=CODE — prefill the invite field (register
    // mode) and remember it for the Google sign-up path too.
    const invite = params.get("invite");
    if (invite) {
      setInviteCode(invite);
      setMode("register");
      try { localStorage.setItem("arena_referral", invite); } catch { /* private mode */ }
    }
  }, []);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { username: username.trim(), password }
          : { username: username.trim(), password, inviteCode: inviteCode.trim() };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Something went wrong.");

      await refresh();
      router.push(mode === "register" ? "/profile" : "/matches");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-6 py-10 space-y-6">
      <div>
        <h1 className="font-display text-2xl text-mist-100">
          {mode === "login" ? "Sign in" : "Create your account"}
        </h1>
        <p className="mt-2 text-sm text-mist-700">
          {mode === "login"
            ? "Welcome back to Arena Live."
            : "Sign up free with Google, or register with an invite code from someone already on the platform."}
        </p>
      </div>

      <a
        href="/api/auth/google"
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-void-700 bg-white px-3 py-2.5 text-sm font-medium text-void-950 transition-opacity hover:opacity-90"
      >
        <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l6-6C34.6 5.1 29.6 3 24 3 12.4 3 3 12.4 3 24s9.4 21 21 21 21-9.4 21-21c0-1.4-.1-2.7-.4-3.5z" />
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.6 15.9 18.9 13 24 13c3.1 0 5.9 1.2 8 3.1l6-6C34.6 5.1 29.6 3 24 3 16.3 3 9.7 7.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 45c5.5 0 10.5-2.1 14.2-5.6l-6.6-5.6C29.6 35.6 27 36.5 24 36.5c-5.2 0-9.6-3.3-11.2-8l-6.5 5C9.6 40.6 16.2 45 24 45z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.2 4.2-4 5.6l6.6 5.6C41.8 35.9 45 30.5 45 24c0-1.4-.1-2.7-.4-3.5z" />
        </svg>
        Continue with Google
      </a>

      

      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-void-700" />
        <span className="text-xs text-mist-700">or</span>
        <div className="h-px flex-1 bg-void-700" />
      </div>

      <div className="flex gap-2 rounded-lg border border-void-700 bg-void-900 p-1">
        {(["login", "register"] as const).map((m) => (
          <button
            key={m}
            onClick={() => {
              setMode(m);
              setError(null);
            }}
            className={clsx(
              "flex-1 rounded-md px-3 py-1.5 text-sm transition-colors",
              mode === m ? "bg-ion-500 text-void-950" : "text-mist-500 hover:text-mist-300"
            )}
          >
            {m === "login" ? "Sign in" : "Register"}
          </button>
        ))}
      </div>

      <Card className="space-y-3">
        <input
          placeholder="Username"
          value={username}
          autoComplete="username"
          onChange={(e) => setUsername(e.target.value)}
          className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
        />
        <input
          type="password"
          placeholder="Password"
          value={password}
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
        />
        {mode === "register" && (
          <input
            placeholder="Invite code"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submit()}
            className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700 font-mono"
          />
        )}

        <Button onClick={submit} disabled={busy} className="w-full">
          {busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}
        </Button>

        {error && <p className="text-xs text-signal-red">{error}</p>}
      </Card>
    </div>
  );
}
