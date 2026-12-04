"use client";

import { useEffect, useState } from "react";

type TaxonomyRow = { id: string; name: string; slug: string; sport_id: string | null; league_id: string | null };
type TaxonomyData = { sports: TaxonomyRow[]; leagues: TaxonomyRow[]; teams: TaxonomyRow[] };

export function useTaxonomy() {
  const [data, setData] = useState<TaxonomyData>({ sports: [], leagues: [], teams: [] });
  useEffect(() => {
    fetch("/api/admin/taxonomy")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: TaxonomyData | null) => {
        if (d) setData({ sports: d.sports ?? [], leagues: d.leagues ?? [], teams: d.teams ?? [] });
      })
      .catch(() => {});
  }, []);
  return data;
}

/**
 * Free-text input + datalist suggestions from the canonical dictionary.
 * The admin can pick a known name (keeps spelling canonical) or type a
 * new one — new names are registered into the dictionary on save so the
 * same entity never forks into two slug pages.
 */
export function TaxonomyCombo({
  label,
  listId,
  suggestions,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  listId: string;
  suggestions: string[];
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs text-mist-500" htmlFor={listId}>
        {label}
      </label>
      <input
        id={listId}
        list={`${listId}-options`}
        className="w-full rounded-md border border-void-700 bg-void-900 px-3 py-2 text-sm text-mist-100 placeholder:text-mist-700"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
      />
      <datalist id={`${listId}-options`}>
        {suggestions.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </div>
  );
}
