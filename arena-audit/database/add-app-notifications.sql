-- Push notifications + app update, controlled from the admin panel.
-- The app polls /api/app/notifications (every ~15 min while running) and
-- shows new rows as local notifications; /api/app/update returns the
-- latest APK link + version for the in-app update prompt.

CREATE TABLE IF NOT EXISTS arena_live_app_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL,
  url text,                        -- optional tap target (opened in browser)
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Single-row config (id = 1) for the in-app update.
CREATE TABLE IF NOT EXISTS arena_live_app_config (
  id int PRIMARY KEY DEFAULT 1,
  latest_version int NOT NULL DEFAULT 1,   -- android versionCode
  version_name text,                       -- e.g. "1.1.0" (display only)
  apk_url text,                            -- direct download link
  release_notes text,
  force_update boolean NOT NULL DEFAULT false,
  updated_at timestamptz
);
INSERT INTO arena_live_app_config (id, latest_version) VALUES (1, 1)
  ON CONFLICT (id) DO NOTHING;

-- Track which notifications each user has seen.
CREATE TABLE IF NOT EXISTS arena_live_app_notif_reads (
  user_id uuid NOT NULL REFERENCES arena_live_users(id) ON DELETE CASCADE,
  notification_id uuid NOT NULL REFERENCES arena_live_app_notifications(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, notification_id)
);
