import type { Metadata } from "next";
import { listTeams } from "@/lib/data/taxonomy";
import { TaxonomyIndex } from "@/components/taxonomy/TaxonomyView";

export const revalidate = 600;

export const metadata: Metadata = {
  title: "Teams | Arena Live",
  description: "Find your team on Arena Live: upcoming fixtures, live match pages with chat, and recent results.",
  alternates: { canonical: "/teams" },
};

export default async function TeamsPage() {
  const entries = await listTeams();
  return (
    <TaxonomyIndex
      title="Teams"
      intro="Pick a team to see its upcoming fixtures and recent results."
      entries={entries}
      href={(s) => `/teams/${s}`}
    />
  );
}
