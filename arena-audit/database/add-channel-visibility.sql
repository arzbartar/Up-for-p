-- Per-channel visibility: show on the website, in the app, or both.
ALTER TABLE arena_live_channels
  ADD COLUMN IF NOT EXISTS show_on_site boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS show_on_app boolean NOT NULL DEFAULT true;
