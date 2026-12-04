-- Match quality variants for the MOBILE APP (master playlist system).
-- Admin adds per-match quality entries in the panel (best first); the app
-- gets them via /api/app/match/[id] → qualities[] and the master playlist at
-- /api/master-match/<matchId>.m3u8. Website player ignores these entirely.
CREATE TABLE IF NOT EXISTS arena_live_match_qualities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES arena_live_matches(id) ON DELETE CASCADE,
  label text NOT NULL,               -- shown in the app quality menu, e.g. "1080p"
  url text NOT NULL,                 -- upstream stream URL (never exposed; proxied+signed)
  referer text,
  user_agent text,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_match_qualities_match
  ON arena_live_match_qualities(match_id, sort_order);
