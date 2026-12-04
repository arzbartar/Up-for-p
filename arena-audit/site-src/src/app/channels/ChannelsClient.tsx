"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, Tv2, Lock } from "lucide-react";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/Primitives";
import { HeroSlider } from "@/components/home/HeroSlider";
import { useSettings } from "@/lib/settings/SettingsContext";
import { slugify } from "@/lib/utils/slug";

interface Channel {
  id: string;
  name: string;
  category: "movies" | "series" | "music" | "news" | "sport" | "kids" | "documentary" | "entertainment" | "adult" | "other";
  logo_url: string | null;
  show_on_site?: boolean;
}

// Display order and labels — sections only render if they actually have
// channels in them, so it's fine to list categories that might be empty.
const SECTIONS: { id: Channel["category"]; label: string; appOnly?: boolean }[] = [
  { id: "sport", label: "Sport" },
  { id: "news", label: "News" },
  { id: "movies", label: "Movies" },
  { id: "series", label: "Series" },
  { id: "kids", label: "Kids" },
  { id: "documentary", label: "Documentary" },
  { id: "entertainment", label: "Entertainment" },
  { id: "music", label: "Music" },
  { id: "adult", label: "18+", appOnly: true },
  { id: "other", label: "Other" },
];

const COLLAPSED_COUNT = 8;

function ChannelTile({ channel, appOnly }: { channel: Channel; appOnly?: boolean }) {
  const art = channel.logo_url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={channel.logo_url}
      alt=""
      className={`h-16 w-16 rounded-xl object-cover bg-void-800 ${appOnly ? "blur-sm" : ""}`}
    />
  ) : (
    <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-void-800 text-mist-700">
      <Tv2 size={20} />
    </div>
  );

  if (appOnly) {
    // 18+ / app-only channels: tile stays crawlable (links to the SEO landing
    // page) but clicking shows the "Available Only on App" message.
    return (
      <a
        href="#"
        onClick={(e) => {
          e.preventDefault();
          const el = document.getElementById("app-only-notice");
          el?.scrollIntoView({ behavior: "smooth", block: "center" });
        }}
        className="flex w-20 shrink-0 flex-col items-center gap-1.5 text-center opacity-90 transition-opacity hover:opacity-100"
      >
        <div className="relative">
          {art}
          <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-void-950/50">
            <Lock size={18} className="text-mist-100" />
          </div>
        </div>
        <p className="line-clamp-2 text-[11px] leading-tight text-mist-400">{channel.name}</p>
      </a>
    );
  }

  return (
    <Link href={`/channels/${channel.id}`} className="flex w-20 shrink-0 flex-col items-center gap-1.5 text-center">
      {art}
      <p className="line-clamp-2 text-[11px] leading-tight text-mist-300">{channel.name}</p>
    </Link>
  );
}

function ChannelSection({ label, channels, appOnly }: { label: string; channels: Channel[]; appOnly?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const hasMore = channels.length > COLLAPSED_COUNT;
  const visible = expanded ? channels : channels.slice(0, COLLAPSED_COUNT);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <h2 className="text-sm font-medium text-mist-100">{label}</h2>
        {appOnly && (
          <span className="flex items-center gap-1 rounded-full border border-void-700 px-2 py-0.5 text-[10px] text-mist-500">
            <Lock size={10} /> App only
          </span>
        )}
      </div>

      {expanded ? (
        <div className="grid grid-cols-4 gap-x-2 gap-y-4 sm:grid-cols-6 md:grid-cols-8">
          {visible.map((c) => (
            <ChannelTile key={c.id} channel={c} appOnly={appOnly} />
          ))}
        </div>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {visible.map((c) => (
            <ChannelTile key={c.id} channel={c} appOnly={appOnly} />
          ))}
        </div>
      )}

      {hasMore && (
        <button
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-1 text-xs font-medium text-ion-500 hover:underline"
        >
          {expanded ? (
            <>
              Show less <ChevronUp size={13} />
            </>
          ) : (
            <>
              See all {channels.length} channels <ChevronDown size={13} />
            </>
          )}
        </button>
      )}
    </div>
  );
}

export default function ChannelsClient({
  initialChannels,
}: {
  initialChannels: Channel[];
}) {
  const { channelsEnabled } = useSettings();
  const [channels, setChannels] = useState<Channel[] | null>(
    initialChannels.length ? initialChannels : null
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!channelsEnabled) return;
    fetch("/api/channels")
      .then((res) => res.json())
      .then((data) => setChannels(data.channels ?? []))
      .catch(() => setError("Could not load channels."));
  }, [channelsEnabled]);

  const byCategory = useMemo(() => {
    if (!channels) return null;
    const map = new Map<string, Channel[]>();
    for (const c of channels) {
      if (!map.has(c.category)) map.set(c.category, []);
      map.get(c.category)!.push(c);
    }
    return map;
  }, [channels]);

  if (!channelsEnabled) {
    return (
      <div className="mx-auto max-w-5xl px-6 py-8">
        <EmptyState title="Coming soon" description="The Channels section is being set up — check back soon." />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-8 space-y-8">
      <HeroSlider section="channels" />

      <div>
        <h2 className="font-display text-2xl text-mist-100">Channels</h2>
        <p className="mt-1 text-sm text-mist-700">Free satellite channels — movies, series, music, news, and sport.</p>
      </div>

      {!channels && !error && (
        <div className="space-y-6">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      )}

      {error && <ErrorState description={error} />}

      {channels && channels.length === 0 && (
        <EmptyState title="No channels yet" description="Check back once the admin adds some." />
      )}

      {byCategory && byCategory.size > 0 && (
        <div className="space-y-8">
          {SECTIONS.filter((s) => byCategory.has(s.id)).map((s) => (
            <ChannelSection key={s.id} label={s.label} channels={byCategory.get(s.id)!} appOnly={s.appOnly} />
          ))}
        </div>
      )}

      {channels && channels.length > 0 && (
        // "Available only on the app" notice — target of every locked tile click.
        <div id="app-only-notice" className="rounded-xl border border-[#8B5CF6]/40 bg-[#8B5CF6]/10 p-6 text-center">
          <p className="text-lg font-semibold text-mist-100">🔒 Available Only on App</p>
          <p className="mt-1 text-sm text-mist-300">
            This channel streams exclusively in the Arena Live app — free, with an HD native player,
            quality selection and subtitles.
          </p>
          <a
            href="/app"
            className="mt-4 inline-block rounded-lg bg-[#22C55E] px-6 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90"
          >
            ⬇️ Download the App
          </a>
        </div>
      )}

      {channels && channels.length > 0 && (
        <section className="space-y-2 border-t border-void-700 pt-6">
          <h2 className="font-display text-sm uppercase tracking-widest text-mist-700">Watch live online</h2>
          <p className="text-xs leading-relaxed text-mist-500">
            {channels.slice(0, 24).map((c, i) => (
              <span key={c.id}>
                {i > 0 && " · "}
                <Link href={`/channels/tag/${slugify(c.name)}`} className="text-mist-400 hover:text-ion-500 hover:underline">
                  {c.name} live
                </Link>
              </span>
            ))}
          </p>
        </section>
      )}
    </div>
  );
}
