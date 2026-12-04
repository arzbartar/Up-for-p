"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { Card, ErrorState, Skeleton, Button, EmptyState } from "@/components/ui/Primitives";
import { StreamPlayer } from "@/components/player/StreamPlayer";
import { useAuth } from "@/lib/auth/AuthContext";
import { useSettings } from "@/lib/settings/SettingsContext";
import { DonateButton } from "@/components/donate/DonateButton";
import { ChannelSeoBlock } from "@/components/channel/ChannelSeoBlock";
import { AppOnlyGate } from "@/components/match/AppOnlyGate";

interface ChannelDetail {
  id: string;
  name: string;
  category: string;
  logo_url: string | null;
  app_only?: boolean | null;
  canWatch: boolean;
  locked?: boolean;
  streams: {
    hlsUrl: string | null;
    hlsUrlBackup: string | null;
    hlsUrlBackup2: string | null;
    embedCode?: string | null;
    embedCodeBackup?: string | null;
    embedCodeBackup2?: string | null;
  } | null;
}

export default function ChannelDetailClient({
  params,
  initialChannel,
}: {
  params: Promise<{ id: string }>;
  initialChannel?: { name: string; category: string; logo_url: string | null } | null;
}) {
  const { id } = use(params);
  const { user } = useAuth();
  const { channelsEnabled } = useSettings();
  const [data, setData] = useState<ChannelDetail | null>(
    initialChannel
      ? {
          id: "",
          name: initialChannel.name,
          category: initialChannel.category,
          logo_url: initialChannel.logo_url,
          canWatch: false,
          streams: null,
        }
      : null
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!channelsEnabled) return;
    fetch(`/api/channels/${id}`)
      .then(async (res) => {
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Could not load channel.");
        return res.json();
      })
      .then(setData)
      .catch((err) => setError(err.message));
  }, [id, user, channelsEnabled]);

  if (!channelsEnabled) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-8">
        <EmptyState title="Coming soon" description="The Channels section is being set up — check back soon." />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-6 py-8 space-y-6">
      <DonateButton />
      <div>
        <Link href="/channels" className="text-xs text-mist-700 hover:text-mist-300">
          ← Channels
        </Link>
      </div>

      {!data && !error && <Skeleton className="aspect-video w-full" />}
      {error && <ErrorState description={error} />}

      {(initialChannel || data) && (
        <ChannelSeoBlock
          name={(data?.name || initialChannel?.name) as string}
          category={(data?.category || initialChannel?.category) as string}
        />
      )}

      {data && (
        <>
          <h1 className="font-display text-2xl text-mist-100">{data.name}</h1>

          {data.app_only === true ? (
            <AppOnlyGate />
          ) : data.canWatch ? (
            <StreamPlayer
              player="legacy"
              hlsUrl={data.streams?.hlsUrl ?? null}
              hlsUrlBackup={data.streams?.hlsUrlBackup ?? null}
              hlsUrlBackup2={data.streams?.hlsUrlBackup2 ?? null}
              embedCode={data.streams?.embedCode ?? null}
              embedCodeBackup={data.streams?.embedCodeBackup ?? null}
              embedCodeBackup2={data.streams?.embedCodeBackup2 ?? null}
            />
          ) : data.locked ? (
            <Card className="flex aspect-video flex-col items-center justify-center gap-3 text-center">
              <Lock size={24} className="text-mist-700" />
              <p className="text-sm font-medium text-mist-100">Premium channels</p>
              <p className="max-w-xs text-sm text-mist-300">
                This channel is part of our Premium 18+ package. Get a subscription to unlock all premium channels.
              </p>
              <Link href="/how-it-works">
                <Button>How to get Premium</Button>
              </Link>
            </Card>
          ) : (
            <Card className="flex aspect-video flex-col items-center justify-center gap-3 text-center">
              <Lock size={24} className="text-mist-700" />
              <p className="text-sm text-mist-300">Sign in to watch this channel.</p>
              <Link href="/signin">
                <Button>Sign in</Button>
              </Link>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
