// A match's stored `status` only ever needs to be set by hand to "ended" —
// "upcoming" flips to "live" automatically the moment kickoff_at passes, no
// admin action required. "ended" always wins (it's a deliberate action) and
// an explicitly-set "live" is left alone even if kickoff_at is in the past
// (e.g. a delayed match the admin started manually before its listed time).
export function effectiveMatchStatus(
  status: "upcoming" | "live" | "ended",
  kickoffAt: string
): "upcoming" | "live" | "ended" {
  if (status === "upcoming" && new Date(kickoffAt).getTime() <= Date.now()) {
    return "live";
  }
  return status;
}
