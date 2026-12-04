-- Raw video URL for the app's "Watch recap" (varzesh3 CDN mp4, etc.)
-- Separate from recap_video_url (site highlight playback page).
ALTER TABLE arena_live_matches ADD COLUMN IF NOT EXISTS app_video_url text;
