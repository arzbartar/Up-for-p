import type { Metadata } from "next";
import { hreflangAlternates } from "@/lib/i18n/landing";

export const metadata: Metadata = {
  title: "Live Football Matches Today | Arena Live",
  description: "Watch today's live football matches online in HD. Kickoff times, live games and upcoming fixtures from the Premier League, La Liga, Serie A, Champions League and more.",
  alternates: { canonical: "/matches", languages: hreflangAlternates() },
  openGraph: { title: "Live Football Matches Today | Arena Live", description: "Watch today's live football matches online in HD. Kickoff times, live games and upcoming fixtures from the Premier League, La Liga, Serie A, Champions League and more.", url: "/matches" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
