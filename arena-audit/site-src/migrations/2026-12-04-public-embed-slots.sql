alter table arena_live_matches add column if not exists public_embed_backup boolean default false;
alter table arena_live_matches add column if not exists public_embed_backup2 boolean default false;
