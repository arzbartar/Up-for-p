import Link from "next/link";

/**
 * Server-rendered, visible, data-driven SEO prose for the channel watch
 * page (same philosophy as MatchSeoBlock): crawlers need real text — the
 * player alone is an empty shell for Google (soft-404 trigger).
 */
export function ChannelSeoBlock({
  name,
  category,
}: {
  name: string;
  category: string;
}) {
  const cat = category.charAt(0).toUpperCase() + category.slice(1);
  return (
    <section className="space-y-2 rounded-xl border border-void-700 bg-void-900/40 p-4 text-sm leading-relaxed text-mist-300">
      <h2 className="font-display text-lg text-mist-100">
        Watch {name} live online free in HD
      </h2>
      <p>
        Arena Live streams <strong className="text-mist-100">{name}</strong> free in HD directly in your
        browser — no app install, no subscription, works on mobile, desktop and smart TV.
        {category === "sport" && " Tune in for live football and top competition coverage."}
        {" "}This is a free {cat.toLowerCase()} channel in our curated live-TV line-up.
      </p>
      <p>
        Looking for live football instead? Browse today&apos;s{" "}
        <Link href="/matches" className="text-ion-500 hover:underline">live matches</Link> with HD streams and
        live chat, check <Link href="/results" className="text-ion-500 hover:underline">live scores</Link>, or
        explore <Link href="/archive" className="text-ion-500 hover:underline">full match recaps</Link> in our
        archive. More free channels are on the{" "}
        <Link href="/channels" className="text-ion-500 hover:underline">channels listing</Link>.
      </p>
    </section>
  );
}
