-- Match visibility (same pattern as channel visibility):
-- show_on_site  → listed on the website (matches page, default TRUE)
-- show_on_app   → listed in the Android app feed (default TRUE)
-- Admin panel: checkboxes in the match edit form. Uncheck "Show in app" to
-- hide a match from the app feed while keeping its website SEO page.
ALTER TABLE arena_live_matches
  ADD COLUMN IF NOT EXISTS show_on_site BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS show_on_app BOOLEAN NOT NULL DEFAULT TRUE;
