-- Indexes for bot log tables: bot polls filter by created_at/posted_at every run.
-- Without these each poll seq-scans the whole table (75k+ seq scans observed).
create index if not exists idx_discord_log_created_at
  on arena_live_discord_log (created_at);
create index if not exists idx_social_log_posted_at
  on arena_live_social_log (posted_at);
