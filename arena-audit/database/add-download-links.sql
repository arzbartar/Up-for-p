-- Editable download links for the site's /app page (managed from the admin panel).
CREATE TABLE IF NOT EXISTS arena_live_download_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  label text NOT NULL,              -- e.g. "Android (phones & tablets) — APK"
  url text NOT NULL,                -- direct APK or CDN link
  notes text,                       -- e.g. "v10 · 95MB · Android 6.0+"
  sort_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
