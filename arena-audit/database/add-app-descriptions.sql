-- App content descriptions.
-- Matches: description shown in the app's match page (falls back to meta_description).
ALTER TABLE arena_live_matches
  ADD COLUMN IF NOT EXISTS app_description text;

-- Channels: name/description block shown per channel in the app.
ALTER TABLE arena_live_channels
  ADD COLUMN IF NOT EXISTS app_description text;
