import type { ReactNode } from "react";
import { LEGAL } from "@/lib/legal";

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className="prose prose-invert prose-sm mx-auto max-w-2xl px-6 py-10 md:py-14 prose-headings:font-display prose-a:text-ion-500">
      <h1>{title}</h1>
      <p className="text-xs text-mist-700">Last updated: {LEGAL.lastUpdated}</p>
      {children}
    </article>
  );
}
