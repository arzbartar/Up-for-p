import type { Metadata } from "next";
import { listCompetitions } from "@/lib/data/taxonomy";
import { TaxonomyIndex } from "@/components/taxonomy/TaxonomyView";

export const revalidate = 600;

export const metadata: Metadata = {
  title: "Competitions: Leagues & Cups | Arena Live",
  description:
    "Browse every league and cup on Arena Live: Premier League, La Liga, Bundesliga, Serie A, Champions League and more. Fixtures, live match pages and results.",
  alternates: { canonical: "/competitions" },
};

export default async function CompetitionsPage() {
  const entries = await listCompetitions();
  return (
    <TaxonomyIndex
      title="Competitions"
      intro="Leagues and cups with fixtures, live match pages and results."
      entries={entries}
      href={(s) => `/competitions/${s}`}
    />
  );
}
