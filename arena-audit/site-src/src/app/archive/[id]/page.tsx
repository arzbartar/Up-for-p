import { redirect, notFound } from "next/navigation";
import { getMatchRow } from "@/lib/data/match";
import { matchSlug } from "@/lib/utils/slug";

export default async function LegacyArchiveRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await getMatchRow(id);
  if (!m) notFound();
  redirect(`/matches/${id}/${matchSlug(m)}`);
}
