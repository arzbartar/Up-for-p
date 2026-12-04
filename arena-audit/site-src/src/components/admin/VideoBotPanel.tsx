"use client";

import { useCallback, useEffect, useState } from "react";
import { Card, Button, Skeleton } from "@/components/ui/Primitives";

type ArchivedVideo = {
  id: string;
  slug: string;
  label: string | null;
  sourceUrl: string | null;
  totalSize: number;
  parts: number;
  createdAt: string;
  playbackUrl: string;
};

type Result = {
  id: string;
  slug: string;
  parts: number;
  totalSize: number;
  playbackUrl: string;
};

// Admin "Video Bot" panel: paste an external clip URL (varzesh3, etc.) —
// the backend streams it, splits into ≤19MB parts, uploads each to the
// Telegram storage worker, and stores the chunk descriptor so the clip is
// served from arenalive.ir/video/[id] (own-domain = indexable by Google).
export function VideoBotPanel() {
  const [url, setUrl] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [history, setHistory] = useState<Result[]>([]);
  const [check, setCheck] = useState<string | null>(null);

  // Archived clips: searchable + editable (label/slug).
  const [q, setQ] = useState("");
  const [archive, setArchive] = useState<ArchivedVideo[] | null>(null);
  const [archiveTotal, setArchiveTotal] = useState(0);
  const [archiveLoading, setArchiveLoading] = useState(false);
  const [editing, setEditing] = useState<{ id: string; label: string; slug: string } | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const loadArchive = useCallback(async (query: string) => {
    setArchiveLoading(true);
    setArchiveError(null);
    try {
      const res = await fetch(`/api/admin/videos?q=${encodeURIComponent(query)}&limit=50`);
      const body = await res.text();
      let data: { videos?: ArchivedVideo[]; total?: number; error?: string };
      try { data = JSON.parse(body); } catch { throw new Error(`HTTP ${res.status}`); }
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      setArchive(data.videos ?? []);
      setArchiveTotal(data.total ?? 0);
    } catch (err) {
      setArchiveError(err instanceof Error ? err.message : "Could not load archive.");
    } finally {
      setArchiveLoading(false);
    }
  }, []);

  useEffect(() => {
    loadArchive("");
  }, [loadArchive]);

  async function saveEdit() {
    if (!editing) return;
    setSavingId(editing.id);
    try {
      const res = await fetch("/api/admin/videos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editing.id, label: editing.label || null, slug: editing.slug || undefined }),
      });
      const body = await res.text();
      let data: { error?: string };
      try { data = JSON.parse(body); } catch { throw new Error(`HTTP ${res.status}`); }
      if (!res.ok) throw new Error(data.error ?? "Save failed.");
      setEditing(null);
      await loadArchive(q);
    } catch (err) {
      setArchiveError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSavingId(null);
    }
  }

  async function submit() {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/admin/videos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, label: label || undefined }),
      });
      const body = await res.text();
      let data: { error?: string; ok?: boolean; id?: string; slug?: string; parts?: number; totalSize?: number; playbackUrl?: string };
      try {
        data = JSON.parse(body);
      } catch {
        // Non-JSON (e.g. Cloudflare error page) — show status + snippet
        throw new Error(`Server error ${res.status}: ${body.slice(0, 120)}`);
      }
      if (!res.ok) throw new Error(data.error ?? `Upload failed (${res.status}).`);
      const result: Result = {
        id: data.id!,
        slug: data.slug!,
        parts: data.parts!,
        totalSize: data.totalSize!,
        playbackUrl: data.playbackUrl!,
      };
      setResult(result);
      setHistory((h) => [result, ...h].slice(0, 10));
      setUrl("");
      setLabel("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card className="space-y-3">
        <div>
          <p className="text-sm font-medium text-mist-100">Video Bot — receive &amp; host on Telegram</p>
          <p className="text-xs text-mist-700">
            Paste an external highlight URL. The clip is downloaded, split into parts, stored on Telegram and
            served from <code className="text-ion-400">arenalive.ir/video/…</code> so Google indexes it as our content.
          </p>
        </div>
        <input
          placeholder="https://video-vcdn1.varzesh3.com/…/clip.mp4"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
        />
        <input
          placeholder="Label (optional) — e.g. Roma 2-0 Inter highlights"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
        />
        <Button onClick={submit} disabled={busy || !url.trim()}>
          {busy ? "Downloading & uploading… (up to 2 min)" : "Receive & upload"}
        </Button>
        {error && <p className="text-xs text-signal-red">{error}</p>}
        {result && (
          <div className="rounded-lg border border-ion-500/40 bg-ion-500/10 p-3 text-xs text-mist-100">
            ✓ Hosted — {result.parts} part(s), {(result.totalSize / 1024 / 1024).toFixed(1)} MB
            <div className="mt-1 flex items-center gap-2">
              <code className="text-ion-400">{result.playbackUrl}</code>
              <button
                className="rounded border border-void-700 px-2 py-0.5 text-mist-300 hover:text-mist-100"
                onClick={() => navigator.clipboard?.writeText(`${location.origin}${result.playbackUrl}`)}
              >
                Copy
              </button>
            </div>
          </div>
        )}
      </Card>

      <Card className="space-y-2">
        <p className="text-xs text-mist-700">
          Uploads failing with a raw HTML error? Run the self-check — it tells you exactly which link is broken
          (env vars, storage worker version, or database).
        </p>
        <Button
          variant="outline"
          onClick={async () => {
            setCheck("running…");
            try {
              const res = await fetch("/api/admin/hosting-check");
              const text = await res.text();
              let body: { ok?: boolean; checks?: { name: string; ok: boolean; detail: string }[] };
              try { body = JSON.parse(text); } catch { throw new Error(`HTTP ${res.status}: ${text.slice(0, 200)}`); }
              if (!body.checks) throw new Error(body as unknown as string);
              setCheck(
                body.checks.map((c) => `${c.ok ? "✓" : "✗"} ${c.name} — ${c.detail}`).join("\n")
              );
            } catch (err) {
              setCheck(`self-check failed: ${err instanceof Error ? err.message : "unknown"}`);
            }
          }}
        >
          Run self-check
        </Button>
        {check && <pre className="whitespace-pre-wrap rounded border border-void-700 bg-void-900 p-2 text-xs text-mist-300">{check}</pre>}
      </Card>

      {history.length > 0 && (
        <Card className="space-y-2">
          <p className="text-sm font-medium text-mist-100">This session</p>
          {history.map((h) => (
            <div key={h.id} className="flex items-center justify-between gap-3 border-t border-void-700 pt-2 first:border-0 first:pt-0">
              <a href={h.playbackUrl} target="_blank" rel="noopener noreferrer" className="truncate text-xs text-ion-400 hover:underline">
                {h.playbackUrl}
              </a>
              <span className="shrink-0 text-xs text-mist-700">{(h.totalSize / 1024 / 1024).toFixed(1)} MB</span>
            </div>
          ))}
        </Card>
      )}

      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-mist-100">Archive — hosted clips ({archiveTotal})</p>
            <p className="text-xs text-mist-700">
              Search and edit old uploads. Label shows on the watch page; slug is the short ID in the URL.
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <input
            placeholder="Search by label or slug — e.g. chelsea, roma…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") loadArchive(q);
            }}
            className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
          />
          <Button variant="outline" onClick={() => loadArchive(q)} disabled={archiveLoading}>
            Search
          </Button>
        </div>
        {archiveError && <p className="text-xs text-signal-red">{archiveError}</p>}
        {archiveLoading && <Skeleton className="h-20 w-full" />}
        {!archiveLoading && archive && archive.length === 0 && (
          <p className="text-xs text-mist-700">No clips match “{q}”.</p>
        )}
        {!archiveLoading && archive && archive.length > 0 && (
          <div className="space-y-2">
            {archive.map((v) => (
              <div key={v.id} className="border-t border-void-700 pt-2 first:border-0 first:pt-0">
                {editing?.id === v.id ? (
                  <div className="space-y-2">
                    <input
                      value={editing.label}
                      onChange={(e) => setEditing({ ...editing, label: e.target.value })}
                      placeholder="Label — shown as the title on the watch page"
                      className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                    />
                    <input
                      value={editing.slug}
                      onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                      placeholder="Slug"
                      className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
                    />
                    <div className="flex gap-2">
                      <Button onClick={saveEdit} disabled={savingId === v.id}>
                        {savingId === v.id ? "Saving…" : "Save"}
                      </Button>
                      <Button variant="outline" onClick={() => setEditing(null)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <a href={v.playbackUrl} target="_blank" rel="noopener noreferrer" className="block truncate text-xs text-ion-400 hover:underline">
                        {v.label || v.slug}
                      </a>
                      <p className="truncate text-[11px] text-mist-700">
                        {v.playbackUrl} · {v.parts} part(s) · {(v.totalSize / 1024 / 1024).toFixed(1)} MB ·{" "}
                        {new Date(v.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      onClick={() => setEditing({ id: v.id, label: v.label ?? "", slug: v.slug })}
                    >
                      Edit
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
