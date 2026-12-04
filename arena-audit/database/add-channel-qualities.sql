-- Channel quality variants (master-playlist system).
-- Admin adds per-channel quality entries in the panel; the site serves them
-- as a dynamic signed HLS master playlist at /api/master/<channelId>.m3u8 and
-- the app's player shows them in its quality menu automatically.
CREATE TABLE IF NOT EXISTS arena_live_channel_qualities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel_id uuid NOT NULL REFERENCES arena_live_channels(id) ON DELETE CASCADE,
  label text NOT NULL,              -- shown in the app quality menu, e.g. "1080p", "SD"
  url text NOT NULL,                -- upstream stream URL (never exposed; proxied+signed)
  sort_order int NOT NULL DEFAULT 0,-- best quality first
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_channel_qualities_channel
  ON arena_live_channel_qualities(channel_id, sort_order);
