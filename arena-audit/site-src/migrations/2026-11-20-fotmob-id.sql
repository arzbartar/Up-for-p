-- Migration: fotmob_id on matches (Stage 3 — summary pages + lineup)
-- Run in Supabase SQL Editor (Dashboard → SQL → New query → paste → Run).
alter table arena_live_matches
  add column if not exists fotmob_id bigint;

-- Public read is not needed: only server-side pages read it via service key.
comment on column arena_live_matches.fotmob_id is
  'FotMob matchId from the Arena Data Worker. Null = no stats/lineup/summary sections.';
