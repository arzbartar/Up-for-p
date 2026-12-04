import Link from "next/link";

/** ARENA LIVE wordmark (public/logo.svg). Plain <img>: it's an SVG, nothing to optimize. */
export function Logo({ className = "h-7 w-auto", href = "/matches" }: { className?: string; href?: string }) {
  return (
    <Link href={href} aria-label="Arena Live, home" className="inline-flex items-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.svg" alt="Arena Live" width={600} height={120} className={className} />
    </Link>
  );
}
