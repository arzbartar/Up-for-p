-- App referral/premium system.
ALTER TABLE arena_live_users
  ADD COLUMN IF NOT EXISTS last_app_seen timestamptz;
-- Crypto payment requests ($2 / 3 months premium):
CREATE TABLE IF NOT EXISTS arena_live_payment_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES arena_live_users(id) ON DELETE CASCADE,
  tx_ref text NOT NULL,            -- txid / reference the user submitted
  wallet text,                     -- which wallet/network
  status text NOT NULL DEFAULT 'pending',  -- pending | approved | rejected
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);
