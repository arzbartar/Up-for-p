"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

export function EmbedCodeBox({ code, light = false, compact = false, label }: { code: string; light?: boolean; compact?: boolean; label?: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = code;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      onClick={copy}
      className={
        "group flex w-full items-center gap-2 rounded-xl2 border px-3 py-2 text-left transition-colors " +
        (light
          ? "border-gray-200 bg-white hover:border-gray-400"
          : "border-void-700 bg-void-950/70 hover:border-void-500")
      }
      aria-label="Copy embed code"
    >
      {label && (
        <span className={"shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold " + (light ? "bg-gray-100 text-gray-600" : "bg-void-800 text-mist-400")}>
          {label}
        </span>
      )}
      <code
        className={
          "min-w-0 flex-1 truncate font-mono " +
          (compact ? "text-[11px] " : light ? "text-sm " : "text-xs ") +
          (light ? "text-gray-900" : "text-signal-green")
        }
      >
        {code}
      </code>
      <span
        className={
          "shrink-0 rounded-lg px-2 py-1 text-[11px] font-medium " +
          (copied
            ? "bg-signal-green/15 text-signal-green"
            : light
              ? "bg-gray-900 text-white group-hover:bg-gray-800"
              : "bg-void-700 text-mist-300 group-hover:bg-void-600")
        }
      >
        {copied ? <Check size={14} className="inline" /> : <Copy size={14} className="inline" />}
        <span className="ml-1">{copied ? "Copied" : "Copy"}</span>
      </span>
    </button>
  );
}
