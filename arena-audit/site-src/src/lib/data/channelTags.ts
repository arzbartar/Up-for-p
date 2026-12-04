// Template copy for channel tag landing pages ("/channels/tag/bein-sports").
// Purely data-driven from the channel name, like MatchSeoBlock is from the
// match — every active channel gets keyword-targeted SEO prose for free.

export function siteTagCopy(name: string): {
  title: string;
  description: string;
  keywords: string[];
  h1: string;
  intro: string;
  watchTitle: string;
  watchCta: string;
  moreTitle: string;
  allChannels: string;
  footer: string;
} {
  const t = `${name} live`;
  return {
    title: `Watch ${t} online free in HD | Arena Live`,
    description: `Stream ${t} in HD for free on Arena Live — no sign-up needed. Also browse more free sport, movie and news channels, live football matches and live scores.`,
    keywords: [t, `watch ${name}`, `${name} online`, `${name} stream`, `${name} free`],
    h1: `Watch ${name} Live Online`,
    intro: `Arena Live streams ${name} free in HD right in your browser — no app install, no subscription. Pick the channel below to start watching, or explore the other free channels we host.`,
    watchTitle: "Watch now",
    watchCta: `Open ${name} live stream`,
    moreTitle: "More free channels",
    allChannels: "Browse all channels",
    footer: `All channels on Arena Live are free, publicly available satellite feeds streamed to you in HD. We also cover live football: every match page has an HD stream, live chat with other fans, and a full recap with highlights after the final whistle.`,
  };
}
