"use client";

import { useEffect, useState } from "react";
import { Heart, Copy, Check, Loader2, X } from "lucide-react";
import { Card } from "@/components/ui/Primitives";

const DONATE_ADDRESS = "0x5895Ee39d6E181Cb25e8aa9304b224822b50a4c8";

// Donofa widget modal: the donation form opens in an iframe overlay on top of
// the page (bank-checkout style). Donofa pages send no X-Frame-Options /
// frame-ancestors header, so embedding is allowed.
function DonateModal({ url, onClose }: { url: string; onClose: () => void }) {
  // Lock body scroll while the overlay is open.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-void-950/80 p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Donation form"
    >
      <div
        className="relative flex h-full max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-xl2 border border-void-700 bg-void-900 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-void-700 px-4 py-2.5">
          <span className="flex items-center gap-2 text-sm text-mist-100">
            <Heart size={15} className="text-ion-500" />
            Donate securely via Donofa
          </span>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-mist-500 transition-colors hover:bg-void-800 hover:text-mist-100"
            aria-label="Close"
          >
            <X size={17} />
          </button>
        </div>
        <iframe
          src={url}
          title="Donofa donation form"
          className="min-h-0 w-full flex-1 bg-white"
          allow="payment"
        />
      </div>
    </div>
  );
}

export default function DonatePage() {
  const [copied, setCopied] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  // Poll the Donofa-backed link every 30s so a link change in the Donofa
  // panel shows up without a redeploy.
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/donate/link", { cache: "no-store" });
        const data = (await res.json()) as { url: string | null };
        if (!cancelled) {
          setLink(data.url);
          setLoaded(true);
        }
      } catch {
        if (!cancelled) setLoaded(true);
      }
    }
    load();
    const t = setInterval(load, 30_000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(DONATE_ADDRESS);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard access can be blocked — the address is on screen anyway.
    }
  }

  return (
    <div className="mx-auto max-w-lg px-6 py-10 space-y-6">
      <div className="flex items-center gap-3">
        <Heart size={22} className="text-ion-500" />
        <h1 className="font-display text-2xl text-mist-100">Support Arena Live</h1>
      </div>

      <p className="text-sm text-mist-500">
        Arena Live is free for members. Donations help cover servers and keep the platform running — entirely
        optional, and they don&apos;t unlock anything extra.
      </p>

      {loaded && link && (
        <>
          <button
            onClick={() => setModalOpen(true)}
            className="flex w-full items-center justify-center gap-2 rounded-xl2 bg-ion-500 px-4 py-3.5 font-medium text-void-950 transition-colors hover:bg-ion-400"
          >
            <Heart size={17} className="fill-current" />
            Donate via Donofa
          </button>
          {modalOpen && <DonateModal url={link} onClose={() => setModalOpen(false)} />}
        </>
      )}
      {loaded && !link && (
        <p className="text-center text-xs text-mist-700">
          Online donations are temporarily unavailable — the crypto address below always works.
        </p>
      )}
      {!loaded && (
        <div className="flex justify-center py-2">
          <Loader2 size={18} className="animate-spin text-mist-700" />
        </div>
      )}

      <Card className="space-y-3">
        <p className="text-sm text-mist-100">Crypto address</p>
        <div className="flex items-center gap-2 rounded-lg bg-void-800 px-3 py-3">
          <code className="min-w-0 flex-1 break-all font-mono text-xs text-mist-100">{DONATE_ADDRESS}</code>
          <button onClick={copy} className="shrink-0 text-mist-500 hover:text-ion-500" aria-label="Copy address">
            {copied ? <Check size={16} className="text-signal-green" /> : <Copy size={16} />}
          </button>
        </div>
        <p className="text-xs text-mist-700">
          Send from any wallet or exchange that supports this address. Double-check the address before sending —
          transfers can&apos;t be reversed.
        </p>
      </Card>
    </div>
  );
}
