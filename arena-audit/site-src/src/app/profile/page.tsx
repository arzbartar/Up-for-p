"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserRound, Pencil, Gift, Copy, Check, LogOut } from "lucide-react";
import { Card, Button, EmptyState, Skeleton } from "@/components/ui/Primitives";
import { useAuth } from "@/lib/auth/AuthContext";
import { useSettings } from "@/lib/settings/SettingsContext";
import { AccountData } from "@/components/profile/AccountData";

function CopyField({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be blocked (insecure context, denied permission) —
      // the value is visible on screen either way, so just ignore it.
    }
  }

  return (
    <div className="flex items-center gap-2 rounded-lg bg-void-800 px-3 py-2">
      <code className="min-w-0 flex-1 truncate font-mono text-sm text-mist-100">{value}</code>
      <button onClick={copy} className="shrink-0 text-mist-500 hover:text-ion-500" aria-label="Copy">
        {copied ? <Check size={15} className="text-signal-green" /> : <Copy size={15} />}
      </button>
    </div>
  );
}

export default function ProfilePage() {
  const { referralEnabled } = useSettings();
  const { user, loading, refresh, logout } = useAuth();
  const router = useRouter();

  const [nameDraft, setNameDraft] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  useEffect(() => {
    if (user) setNameDraft(user.displayName ?? "");
  }, [user]);

  async function saveName() {
    const name = nameDraft.trim();
    if (!name) return;
    setSavingName(true);
    setNameError(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: name }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Could not save your name.");
      await refresh();
      setEditingName(false);
    } catch (err) {
      setNameError(err instanceof Error ? err.message : "Could not save your name.");
    } finally {
      setSavingName(false);
    }
  }

  if (loading) return <div className="mx-auto max-w-xl px-6 py-8"><Skeleton className="h-40 w-full" /></div>;

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-6 py-8 space-y-4">
        <h1 className="font-display text-2xl text-mist-100">Profile</h1>
        <EmptyState title="You're not signed in" description="Sign in to manage your name and invite code." />
        <Link href="/signin">
          <Button>Sign in</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-6 py-8 space-y-6">
      <h1 className="font-display text-2xl text-mist-100">Profile</h1>

      <Card className="space-y-4">
        <div className="flex items-center gap-3">
          <UserRound size={20} className="text-ion-500" />
          <div className="min-w-0 flex-1">
            <p className="text-sm text-mist-100">Your name in chat</p>
            <p className="mt-0.5 truncate text-xs text-mist-700">@{user.username}</p>
          </div>
        </div>

        {!editingName ? (
          <div className="flex items-center justify-between rounded-lg bg-void-800 px-4 py-3">
            <span className="text-sm text-mist-100">{user.displayName || user.username}</span>
            <button
              onClick={() => {
                setNameDraft(user.displayName ?? "");
                setEditingName(true);
              }}
              className="flex items-center gap-1.5 text-xs text-ion-500 hover:text-ion-400"
            >
              <Pencil size={13} /> Edit
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <input
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value.slice(0, 20))}
              placeholder="e.g. Nanna"
              maxLength={20}
              className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
            />
            <div className="flex items-center gap-2">
              <Button onClick={saveName} disabled={savingName || !nameDraft.trim()}>
                {savingName ? "Saving…" : "Save"}
              </Button>
              <Button variant="ghost" onClick={() => setEditingName(false)} disabled={savingName}>
                Cancel
              </Button>
            </div>
            {nameError && <p className="text-xs text-signal-red">{nameError}</p>}
          </div>
        )}
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center gap-3">
          <Gift size={20} className="text-ion-500" />
          <div>
            <p className="text-sm text-mist-100">Your invite code</p>
            <p className="mt-0.5 text-xs text-mist-700">
              Share this with friends — it's the only way they can register.
            </p>
          </div>
        </div>
        <CopyField value={user.inviteCode} />
        {referralEnabled && (
          <>
            {typeof window !== "undefined" && (
              <CopyField value={`${window.location.origin}/signin?invite=${user.inviteCode}`} />
            )}
            <p className="text-xs text-mist-700">
              Or share your personal link: <span className="text-mist-300">/signin?invite={user.inviteCode}</span>
            </p>
          </>
        )}
        {referralEnabled && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-mist-300">
              {user.invitedCount}/10 invited
            </span>
            <span className={user.invitedCount >= 10 ? "text-ion-500" : "text-mist-700"}>
              {user.invitedCount >= 10 ? "🎉 3-month Premium earned!" : "Invite 10 → earn 3 months of Premium (18+ access)"}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-void-800">
            <div
              className="h-full rounded-full bg-ion-500 transition-all"
              style={{ width: `${Math.min(100, (user.invitedCount / 10) * 100)}%` }}
            />
          </div>
          {user.invitedCount >= 10 && user.plan !== "premium" && (
            <p className="text-xs text-signal-amber">Your reward is being processed — refresh in a minute.</p>
          )}
        </div>
        )}
        {!referralEnabled && (
          <p className="text-xs text-mist-700">
            Invite rewards are coming soon — invite 10 friends and earn 3 months of Premium. Your invited count is already being tracked: {user.invitedCount}.
          </p>
        )}
        <p className="text-xs text-mist-700">
          {user.invitedCount} {user.invitedCount === 1 ? "friend" : "friends"} joined with your code
          {user.inviteMaxUses !== null && ` · limit ${user.invitedCount}/${user.inviteMaxUses}`}
          {user.inviteExpiresAt && ` · expires ${new Date(user.inviteExpiresAt).toLocaleDateString()}`}
        </p>
      </Card>

      <AccountData username={user.username} />

      <Button
        variant="outline"
        onClick={async () => {
          await logout();
          router.push("/matches");
        }}
      >
        <LogOut size={14} /> Sign out
      </Button>
    </div>
  );
}
