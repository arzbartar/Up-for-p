-- App-exclusive content: when true, the website shows an "Only on App"
-- gate (with a Download App button) instead of the player. The app's own
-- feed already filters show_on_app; app_only marks PREMIUM/EXCLUSIVE
-- items (e.g. Messi Cup) that must never leak to the website.
ALTER TABLE arena_live_matches
  ADD COLUMN IF NOT EXISTS app_only boolean NOT NULL DEFAULT false;

ALTER TABLE arena_live_channels
  ADD COLUMN IF NOT EXISTS app_only boolean NOT NULL DEFAULT false;

-- Indexes for the site-side filters.
CREATE INDEX IF NOT EXISTS idx_matches_app_only ON arena_live_matches (app_only) WHERE app_only;
CREATE INDEX IF NOT EXISTS idx_channels_app_only ON arena_live_channels (app_only) WHERE app_only;
