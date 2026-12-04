"use client";

import { useCallback, useRef, useState } from "react";

type RichTextEditorProps = {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  rows?: number;
  className?: string;
};

type UploadState = { busy: boolean; error: string | null; lastUrl: string | null };

// Markdown editor with a one-click "host image on Telegram" button.
// Paste an external image URL → it is uploaded via /api/admin/images
// (which converts it to our own /api/image/<file_id> link) and inserted
// into the text as Markdown. Existing links in the text are NOT rewritten
// automatically — only what you insert through the button gets converted,
// keeping the writer in control.
export function RichTextEditor({ value, onChange, placeholder, rows = 6, className }: RichTextEditorProps) {
  const ref = useRef<HTMLTextAreaElement | null>(null);
  const [imgOpen, setImgOpen] = useState(false);
  const [imgUrl, setImgUrl] = useState("");
  const [upload, setUpload] = useState<UploadState>({ busy: false, error: null, lastUrl: null });

  // Wrap selection with markdown markers (bold / link / list).
  const wrap = useCallback(
    (before: string, after = before) => {
      const el = ref.current;
      if (!el) return;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const selected = value.slice(start, end) || "text";
      const next = value.slice(0, start) + before + selected + after + value.slice(end);
      onChange(next);
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(start + before.length, start + before.length + selected.length);
      });
    },
    [value, onChange]
  );

  const insertAtCursor = useCallback(
    (text: string) => {
      const el = ref.current;
      const pos = el ? el.selectionStart : value.length;
      const next = value.slice(0, pos) + text + value.slice(pos);
      onChange(next);
      requestAnimationFrame(() => {
        el?.focus();
        el?.setSelectionRange(pos + text.length, pos + text.length);
      });
    },
    [value, onChange]
  );

  async function hostImage() {
    if (!imgUrl.trim()) return;
    setUpload({ busy: true, error: null, lastUrl: null });
    try {
      const res = await fetch("/api/admin/images", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: imgUrl.trim() }),
      });
      const text = await res.text();
      let body: { error?: string; imageUrl?: string };
      try {
        body = JSON.parse(text);
      } catch {
        throw new Error(`Server error ${res.status}: ${text.slice(0, 120)}`);
      }
      if (!res.ok || !body.imageUrl) throw new Error(body.error ?? "Upload failed.");
      insertAtCursor(`![image](${body.imageUrl})\n`);
      setUpload({ busy: false, error: null, lastUrl: body.imageUrl });
      setImgUrl("");
      setImgOpen(false);
    } catch (err) {
      setUpload({ busy: false, error: err instanceof Error ? err.message : "Upload failed.", lastUrl: null });
    }
  }

  const btn =
    "rounded border border-void-700 px-2 py-1 text-xs text-mist-300 hover:border-ion-500/50 hover:text-mist-100";

  return (
    <div className={className}>
      <div className="mb-1 flex flex-wrap items-center gap-1">
        <button type="button" className={btn} onClick={() => wrap("**")} title="Bold">
          B
        </button>
        <button type="button" className={`${btn} italic`} onClick={() => wrap("*")} title="Italic">
          i
        </button>
        <button type="button" className={btn} onClick={() => wrap("\n- ", "")} title="List">
          • List
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => {
            const el = ref.current;
            const start = el ? el.selectionStart : 0;
            const end = el ? el.selectionEnd : 0;
            const sel = value.slice(start, end);
            if (!sel) {
              insertAtCursor("[link](https://)");
            } else {
              onChange(value.slice(0, start) + `[${sel}](https://)` + value.slice(end));
            }
          }}
          title="Link"
        >
          🔗
        </button>
        <button type="button" className={btn} onClick={() => setImgOpen((o) => !o)} title="Host image on Telegram">
          🖼 Image
        </button>
        {upload.lastUrl && <span className="text-xs text-mist-700">last: {upload.lastUrl}</span>}
      </div>

      {imgOpen && (
        <div className="mb-2 flex gap-2">
          <input
            placeholder="External image URL (will be re-hosted on arenalive.ir)"
            value={imgUrl}
            onChange={(e) => setImgUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                hostImage();
              }
            }}
            className="flex-1 rounded-lg border border-void-700 bg-void-900 px-3 py-1.5 text-xs text-mist-100 placeholder:text-mist-700"
          />
          <button
            type="button"
            onClick={hostImage}
            disabled={upload.busy || !imgUrl.trim()}
            className="rounded-lg bg-ion-500/20 px-3 py-1.5 text-xs text-ion-400 hover:bg-ion-500/30 disabled:opacity-50"
          >
            {upload.busy ? "Uploading…" : "Host & insert"}
          </button>
        </div>
      )}
      {upload.error && <p className="mb-2 text-xs text-signal-red">{upload.error}</p>}

      <textarea
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        rows={rows}
        className="w-full rounded-lg border border-void-700 bg-void-900 px-3 py-2 font-mono text-sm text-mist-100 placeholder:text-mist-700"
      />
      <p className="mt-1 text-xs text-mist-700">
        Markdown: **bold**, *italic*, [link](url), ![image](url), - list
      </p>
    </div>
  );
}
