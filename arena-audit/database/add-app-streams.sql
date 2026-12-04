-- App-specific direct m3u8 links per match (Main app / Persian app).
-- These are ONLY consumed by the mobile app (see /api/app/match/[id]) —
-- the website player ignores them. Run in Supabase SQL editor.
ALTER TABLE arena_live_matches
  ADD COLUMN IF NOT EXISTS app_m3u8_main text,
  ADD COLUMN IF NOT EXISTS app_m3u8_persian text,
  ADD COLUMN IF NOT EXISTS app_referer text,
  ADD COLUMN IF NOT EXISTS app_user_agent text;
