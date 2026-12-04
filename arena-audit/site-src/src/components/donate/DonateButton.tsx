"use client";

import { useEffect, useState } from "react";
import { Heart, Copy, Check, X } from "lucide-react";

const DONATE_ADDRESS = "0x5895Ee39d6E181Cb25e8aa9304b224822b50a4c8";

// Donofa widget modal — same bank-checkout style overlay as /donate.
function DonateModal({ url, onClose }: { url: string; onClose: () => void }) {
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
        <iframe src={url} title="Donofa donation form" className="min-h-0 w-full flex-1 bg-white" allow="payment" />
      </div>
    </div>
  );
}

// Floating donate button shown on stream pages (live match + channel player).
// Fetches the Donofa link once; if no link resolves, it falls back to a
// copy-address popover so the button is never useless.
export function DonateButton() {
  const [link, setLink] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [showAddress, setShowAddress] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/donate/link", { cache: "no-store" })
      .then((res) => res.json() as Promise<{ url: string | null }>)
      .then((data) => {
        if (!cancelled) setLink(data.url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(DONATE_ADDRESS);
      setCopied(true);
      setTimeout(() => {
        setCopied(false);
        setShowAddress(false);
      }, 1500);
    } catch {
      // Clipboard blocked — the address stays visible in the popover.
    }
  }

  return (
    <>
      <button
        onClick={() => (link ? setModalOpen(true) : setShowAddress((s) => !s))}
        className="fixed right-4 bottom-20 z-40 flex h-11 items-center gap-1.5 rounded-full bg-ion-500 px-4 text-sm font-medium text-void-950 shadow-lg shadow-void-950/50 transition-colors hover:bg-ion-400 md:bottom-6"
        aria-label="Support Arena Live"
      >
        <Heart size={15} className="fill-current" />
        Donate
      </button>

      {showAddress && (
        <div className="fixed right-4 bottom-36 z-40 w-72 rounded-xl2 border border-void-700 bg-void-900 p-3 shadow-xl md:bottom-20">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-mist-100">Crypto address</span>
            <button onClick={() => setShowAddress(false)} className="text-mist-700 hover:text-mist-300" aria-label="Close">
              <X size={14} />
            </button>
          </div>
          <div className="flex items-center gap-2 rounded-lg bg-void-800 px-2.5 py-2">
            <code className="min-w-0 flex-1 break-all font-mono text-[10px] leading-relaxed text-mist-100">
              {DONATE_ADDRESS}
            </code>
            <button onClick={copyAddress} className="shrink-0 text-mist-500 hover:text-ion-500" aria-label="Copy address">
              {copied ? <Check size={14} className="text-signal-green" /> : <Copy size={14} />}
            </button>
          </div>
        </div>
      )}

      {modalOpen && link && <DonateModal url={link} onClose={() => setModalOpen(false)} />}
    </>
  );
}
