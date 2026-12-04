-- Migration: public_embed on matches (public embed box on /embeds)
-- Run in Supabase SQL Editor (Dashboard → SQL → New query → paste → Run).
alter table arena_live_matches
  add column if not exists public_embed boolean default false;

comment on column arena_live_matches.public_embed is
  'When true and embed_code is set, the match embed shows on /embeds for anyone to copy.';
