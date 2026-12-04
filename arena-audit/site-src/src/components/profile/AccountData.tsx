"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Download, Trash2, ShieldCheck } from "lucide-react";
import { Card, Button } from "@/components/ui/Primitives";
import { useAuth } from "@/lib/auth/AuthContext";

export function AccountData({ username }: { username: string }) {
  const { refresh } = useAuth();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function deleteAccount() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/profile", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmUsername: typed }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Could not delete your account.");
      await refresh();
      router.push("/matches");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete your account.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2">
        <ShieldCheck size={15} className="text-mist-700" />
        <p className="text-sm font-medium text-mist-100">Privacy & your data</p>
      </div>
      <p className="text-xs text-mist-700">
        Download a copy of everything we store about you, or permanently delete your account. See the{" "}
        <Link href="/privacy" className="text-ion-500 hover:underline">privacy policy</Link>.
      </p>
      <div className="flex flex-wrap gap-2">
        <a
          href="/api/profile/export"
          className="inline-flex items-center gap-2 rounded-lg border border-void-600 px-4 py-2 text-sm font-medium text-mist-100 hover:bg-void-800"
        >
          <Download size={14} /> Download my data
        </a>
        {!confirming && (
          <Button variant="outline" onClick={() => setConfirming(true)} className="border-signal-red/30 text-signal-red">
            <Trash2 size={14} /> Delete account
          </Button>
        )}
      </div>

      {confirming && (
        <div className="space-y-2 rounded-lg border border-signal-red/30 p-3">
          <p className="text-xs text-mist-300">
            This deletes your account, chat messages and follows forever. Type <code className="text-mist-100">{username}</code> to confirm.
          </p>
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100"
            autoComplete="off"
          />
          <div className="flex gap-2">
            <Button
              onClick={deleteAccount}
              disabled={busy || typed.trim().toLowerCase() !== username.toLowerCase()}
              className="bg-signal-red text-white hover:bg-signal-red/90"
            >
              {busy ? "Deleting…" : "Delete forever"}
            </Button>
            <Button variant="ghost" onClick={() => { setConfirming(false); setTyped(""); setError(null); }}>
              Cancel
            </Button>
          </div>
          {error && <p className="text-xs text-signal-red">{error}</p>}
        </div>
      )}
    </Card>
  );
}
