"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Tv, Trophy, UserRound, Heart, Newspaper, Tv2, Shield, MessageSquareText } from "lucide-react";
import { clsx } from "clsx";
import { useSettings } from "@/lib/settings/SettingsContext";

// Admin is intentionally absent — see the note in Sidebar.tsx.
const ITEMS = [
  { href: "/matches", label: "Matches", icon: Tv },
  { href: "/channels", label: "Channels", icon: Tv2, requiresChannels: true },
  { href: "/competitions", label: "Leagues", icon: Shield },
  { href: "/archive", label: "Archive", icon: Newspaper },
  { href: "/results", label: "Results", icon: Trophy },
  { href: "/profile", label: "Profile", icon: UserRound },
];

export function MobileNav() {
  const pathname = usePathname();
  const { channelsEnabled } = useSettings();
  const items = ITEMS.filter((item) => !item.requiresChannels || channelsEnabled);

  return (
    <>
    {/* Floating quick actions (donate + feedback) above the bottom bar */}
    <div className="md:hidden fixed bottom-16 right-3 z-40 flex flex-col gap-2">
      <Link
        href="/donate"
        aria-label="Donate"
        className="flex h-10 w-10 items-center justify-center rounded-full bg-ion-500 text-void-950 shadow-lg shadow-ion-500/30"
      >
        <Heart size={17} />
      </Link>
      <Link
        href="/feedback"
        aria-label="Feedback"
        className="flex h-10 w-10 items-center justify-center rounded-full border border-void-700 bg-void-900 text-mist-300 shadow-lg"
      >
        <MessageSquareText size={17} />
      </Link>
    </div>
    <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-void-700 bg-void-900/95 backdrop-blur-sm">
      <div className="flex items-stretch justify-between px-1">
        {items.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname?.startsWith(href + "/");
          return (
            <Link
              key={href}
              href={href}
              className={clsx(
                "flex-1 flex flex-col items-center gap-1 py-2.5 text-[11px]",
                active ? "text-ion-500" : "text-mist-700"
              )}
            >
              <Icon size={19} strokeWidth={1.75} />
              {label}
            </Link>
          );
        })}
      </div>
    </nav>
    </>
  );
}
