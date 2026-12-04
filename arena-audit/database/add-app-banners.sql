-- Custom promo banners for the mobile app slider (like the website hero).
-- Managed from the admin panel; shown in the app's Matches tab slider.
CREATE TABLE IF NOT EXISTS arena_live_app_banners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  subtitle text,
  image_url text NOT NULL,
  link_url text,
  sort_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
