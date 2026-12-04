import type { Metadata } from "next";
import Link from "next/link";
import { Tv, Newspaper, Trophy } from "lucide-react";

export const metadata: Metadata = {
  title: "Page not found | Arena Live",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-6 py-20 text-center md:py-28">
      <p className="font-display text-6xl font-semibold text-ion-500">404</p>
      <h1 className="mt-4 font-display text-xl text-mist-100">This page went off the pitch</h1>
      <p className="mt-2 text-sm text-mist-500">
        The match or channel may have ended, moved, or never existed. Try one of these instead:
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-2">
        <Link href="/matches" className="inline-flex items-center gap-2 rounded-lg bg-ion-500 px-4 py-2 text-sm font-medium text-void-950 hover:bg-ion-400">
          <Tv size={14} /> Live matches
        </Link>
        <Link href="/archive" className="inline-flex items-center gap-2 rounded-lg border border-void-600 px-4 py-2 text-sm font-medium text-mist-100 hover:bg-void-800">
          <Newspaper size={14} /> Match archive
        </Link>
        <Link href="/results" className="inline-flex items-center gap-2 rounded-lg border border-void-600 px-4 py-2 text-sm font-medium text-mist-100 hover:bg-void-800">
          <Trophy size={14} /> Results
        </Link>
      </div>
    </div>
  );
}
