import Link from "next/link";

/// Shown in place of the player for app-exclusive matches/channels on the
/// website: the tile stays listed (SEO + discovery) but playback is
/// reserved for the mobile app.
export function AppOnlyGate() {
  return (
    <div className="flex aspect-video w-full flex-col items-center justify-center gap-4 rounded-2xl border border-ion-500/25 bg-[#1B1430]/80 text-center">
      <span className="inline-flex items-center gap-2 rounded-full bg-ion-500/15 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-ion-500">
        ⭐ Only
      </span>
      <p className="max-w-sm px-4 text-sm text-mist-300">
        This event is exclusive to the Arena Live app. Download the app to watch it.
      </p>
      <Link
        href="/app"
        className="inline-flex items-center gap-2 rounded-xl bg-[#22c55e] px-6 py-3 text-sm font-bold text-black shadow-lg shadow-[#22c55e]/30 transition-transform hover:scale-105"
      >
        ↓ Download App
      </Link>
    </div>
  );
}
