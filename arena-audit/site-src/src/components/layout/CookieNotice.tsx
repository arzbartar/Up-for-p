"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

const KEY = "arena_cookie_notice_v1";

/**
 * Arena Live only sets strictly-necessary cookies (the login session) and
 * uses cookieless analytics, so under GDPR / ePrivacy no consent is
 * required: this is an information notice, not a consent wall. If you ever
 * add tracking/ads cookies, this must become a real opt-in banner.
 */
export function CookieNotice() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    try {
      if (!localStorage.getItem(KEY)) setShow(true);
    } catch {
      // storage blocked: just don't show it
    }
  }, []);

  if (!show) return null;

  return (
    <div
      role="region"
      aria-label="Cookie notice"
      className="fixed inset-x-3 bottom-20 z-50 mx-auto max-w-lg rounded-xl border border-void-600 bg-void-900/95 p-4 text-xs text-mist-300 shadow-xl backdrop-blur-sm md:bottom-4"
    >
      <p>
        We only use essential cookies to keep you signed in, plus privacy-friendly analytics with no cookies or
        tracking. No ads, no profiling.{" "}
        <Link href="/privacy" className="text-ion-500 underline-offset-2 hover:underline">
          Privacy policy
        </Link>
      </p>
      <div className="mt-3 flex justify-end">
        <button
          onClick={() => {
            try {
              localStorage.setItem(KEY, new Date().toISOString());
            } catch {}
            setShow(false);
          }}
          className="rounded-lg bg-ion-500 px-3 py-1.5 text-xs font-medium text-void-950 hover:bg-ion-400"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
