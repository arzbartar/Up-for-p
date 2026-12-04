-- Arena Live — Prediction game (monthly leaderboard, premium rewards)
-- Run in Supabase SQL Editor.

-- One prediction per user per match: exact scoreline (home goals, away goals).
create table if not exists arena_live_predictions (
  id uuid primary key default gen_random_uuid(),
  -- FotMob match id (the shared id across site + data worker), not the site uuid.
  fotmob_id bigint not null,
  user_id uuid not null references arena_live_users (id) on delete cascade,
  home_goals integer check (home_goals between 0 and 15),
  away_goals integer check (away_goals between 0 and 15),
  -- "home" | "draw" | "away" (derived from the score when an exact score is given).
  outcome text not null default 'draw' check (outcome in ('home','draw','away')),
  -- null until the match is finished and scored.
  points integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (fotmob_id, user_id)
);

create index if not exists idx_arena_live_predictions_user
  on arena_live_predictions (user_id, created_at desc);
create index if not exists idx_arena_live_predictions_match
  on arena_live_predictions (fotmob_id);

-- Monthly leaderboard aggregates from points; month key as YYYY-MM (UTC) so
-- the "top 3 of the month" reward is a simple query at month rollover.
alter table arena_live_predictions enable row level security;

-- Plan columns are already in production (referral feature). Idempotent
-- safety net in case a fresh database is provisioned:
alter table arena_live_users add column if not exists plan text;
alter table arena_live_users add column if not exists plan_expires_at timestamptz;

-- MIGRATION — if you already ran the first version of this file:
-- alter table arena_live_predictions add column if not exists outcome text;
-- update arena_live_predictions set outcome = case when home_goals > away_goals then 'home' when home_goals < away_goals then 'away' else 'draw' end where outcome is null;
-- alter table arena_live_predictions alter column outcome set not null;
-- alter table arena_live_predictions alter column outcome set default 'draw';
-- alter table arena_live_predictions alter column home_goals drop not null;
-- alter table arena_live_predictions alter column away_goals drop not null;
