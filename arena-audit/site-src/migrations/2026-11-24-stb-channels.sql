-- STB portal channels: link channels table to the STB worker resolver.
-- Run in Supabase SQL editor (safe, idempotent).
alter table arena_live_channels add column if not exists stb_channel_id text;
create unique index if not exists uq_channels_stb_id
  on arena_live_channels (stb_channel_id) where stb_channel_id is not null;
