"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Tv, Trophy, UserRound, Heart, Newspaper, Tv2, Shield, MessageSquareText } from "lucide-react";
import { clsx } from "clsx";
import { useSettings } from "@/lib/settings/SettingsContext";
import { Logo } from "@/components/ui/Logo";
import { SocialIcons } from "./SocialIcons";
import { LanguageSwitcher } from "./LanguageSwitcher";

// Admin is deliberately NOT listed here. It stays reachable at /admin for
// people who have the role, but showing a locked door to every visitor
// isn't useful — the route is access-controlled server-side regardless.
const NAV_ITEMS = [
  { href: "/matches", label: "Matches", icon: Tv },
  { href: "/channels", label: "Channels", icon: Tv2, requiresChannels: true },
  { href: "/competitions", label: "Leagues", icon: Shield },
  { href: "/archive", label: "Archive", icon: Newspaper },
  { href: "/results", label: "Results", icon: Trophy },
  { href: "/profile", label: "Profile", icon: UserRound },
];

export function Sidebar() {
  const pathname = usePathname();
  const { channelsEnabled } = useSettings();
  const items = NAV_ITEMS.filter((item) => !item.requiresChannels || channelsEnabled);

  return (
    <aside className="hidden md:flex w-60 shrink-0 flex-col border-r border-void-700 bg-void-900/60 backdrop-blur-sm md:sticky md:top-0 md:h-screen md:overflow-y-auto">
      <div className="px-6 py-6">
        <Logo className="h-8 w-auto" />
        <SocialIcons className="mt-3" />
        <div className="mt-3">
          <LanguageSwitcher />
        </div>
        <a
          href="/app"
          className="mt-4 flex items-center justify-center gap-2 rounded-full bg-[#22C55E] px-4 py-2 text-xs font-bold text-void-950 shadow-[0_0_20px_-4px_#22C55E] transition-transform active:scale-95 hover:brightness-110"
        >
          ⬇ Download App
        </a>
      </div>

      <nav className="flex-1 px-3 space-y-1">
        {items.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname?.startsWith(href + "/");
          return (
            <Link
              key={href}
              href={href}
              className={clsx(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                active ? "bg-void-700 text-mist-100" : "text-mist-500 hover:bg-void-800 hover:text-mist-300"
              )}
            >
              <Icon size={17} strokeWidth={1.75} />
              {label}
            </Link>
          );
        })}
      </nav>

      {/* Donate / Feedback sit at the very bottom of the nav, under every other item */}
      <div className="flex gap-2 border-t border-void-700 px-3 pt-3 pb-2">
        <Link
          href="/donate"
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-ion-500/40 bg-ion-500/10 px-2 py-2 text-xs font-medium text-ion-500 transition-colors hover:bg-ion-500/20"
        >
          <Heart size={14} /> Donate
        </Link>
        <Link
          href="/feedback"
          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-void-700 px-2 py-2 text-xs font-medium text-mist-500 transition-colors hover:text-mist-300"
        >
          <MessageSquareText size={14} /> Feedback
        </Link>
      </div>
      <div className="px-6 py-3 text-xs text-mist-700">ArenaX · Sports Streaming</div>
    </aside>
  );
}
