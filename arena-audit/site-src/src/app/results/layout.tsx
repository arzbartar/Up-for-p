import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Football Results, Fixtures & Standings | Arena Live",
  description: "Latest football scores, fixtures and league tables for the Premier League, La Liga, Bundesliga, Serie A, Ligue 1, Champions League and more.",
  alternates: { canonical: "/results" },
  openGraph: { title: "Football Results, Fixtures & Standings | Arena Live", description: "Latest football scores, fixtures and league tables for the Premier League, La Liga, Bundesliga, Serie A, Ligue 1, Champions League and more.", url: "/results" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
