-- Arena Live — database schema (Supabase / Postgres)
--
-- Auth model: invite-only username + password accounts. No wallet, no
-- on-chain anything. Nobody can register without a valid invite code:
-- either the seed code (SEED_INVITE_CODE env var) or the personal code
-- that every registered user is automatically given to invite friends.

create table if not exists arena_live_matches (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  -- 'vs'    — two competitors, shown as "Home vs Away" (football, etc).
  -- 'event' — a single listing, shown as just the title (rally stage,
  --           GP qualifying/race, or anything without a head-to-head).
  format text not null default 'vs',
  home_team text,
  away_team text,
  competition text,
  kickoff_at timestamptz not null,
  status text not null default 'upcoming',
  thumbnail_url text,
  hd_url text,
  sd_url text,
  referer_header text,
  user_agent text,
  embed_code text,
  -- Two optional mirror sources — shown to viewers as "Backup 1"/"Backup 2"
  -- toggle buttons if the primary embed is down for them.
  embed_code_backup text,
  embed_code_backup2 text,
  -- "For Iran" sources — domestic-friendly mirrors. Some global stream
  -- hosts are blocked or throttled inside Iran; when these are filled the
  -- viewer gets an extra "برای ایران" (For Iran) button under the player
  -- that switches to this embed/HLS pair.
  embed_code_iran text,
  hd_url_iran text,
  hd_url_iran_backup text,
  hd_url_iran_backup2 text,
  -- Filled in once a match has ended, to power the public SEO archive
  -- (/archive) — final score plus a short human-written recap. Both
  -- optional; a match with neither just doesn't show up in the archive.
  home_score integer,
  away_score integer,
  recap text,
  -- Optional, separate from recap — if set, used verbatim as the page's
  -- meta description (and OG description) instead of auto-truncating the
  -- recap text. Google snippet length, so keep it ~150-160 chars.
  meta_description text,
  -- Optional venue, e.g. "Vitality Stadium, Bournemouth, GB" — split into
  -- name/locality/country for the SportsEvent JSON-LD "location" field.
  venue_name text,
  venue_locality text,
  venue_country text,
  -- A link the admin pastes (YouTube/Vimeo/direct mp4) — not an upload.
  -- Rendered as an embedded player on the archive page for that match.
  recap_video_url text,
  created_at timestamptz not null default now()
);

-- MIGRATION — run this if arena_live_matches already exists without the
-- format column / with home_team, away_team as NOT NULL:
-- alter table arena_live_matches add column if not exists format text not null default 'vs';
-- alter table arena_live_matches alter column home_team drop not null;
-- alter table arena_live_matches add column if not exists embed_code_iran text;
-- alter table arena_live_matches add column if not exists hd_url_iran text;
-- alter table arena_live_matches alter column away_team drop not null;
-- alter table arena_live_matches add column if not exists embed_code_backup text;
-- alter table arena_live_matches add column if not exists embed_code_backup2 text;
-- alter table arena_live_matches add column if not exists home_score integer;
-- alter table arena_live_matches add column if not exists away_score integer;
-- alter table arena_live_matches add column if not exists recap text;
-- alter table arena_live_matches add column if not exists recap_video_url text;
-- alter table arena_live_matches add column if not exists meta_description text;
-- alter table arena_live_matches add column if not exists venue_name text;
-- alter table arena_live_matches add column if not exists venue_locality text;
-- alter table arena_live_matches add column if not exists venue_country text;

create index if not exists idx_arena_live_matches_kickoff
  on arena_live_matches (kickoff_at desc);

-- One row per account.
--   invite_code   — this user's own code, handed out to invite others.
--   invited_by    — which user's code they signed up with (null for the
--                   very first accounts, who used the seed code).
--   is_admin      — grants access to the hidden /admin panel.
create table if not exists arena_live_users (
  id uuid primary key default gen_random_uuid(),
  username text not null unique,
  -- Nullable — Google-signup accounts have no password at all.
  password_hash text,
  display_name text,
  email text,
  -- Set only for accounts created/linked via "Continue with Google".
  google_id text unique,
  invite_code text not null unique,
  invited_by uuid references arena_live_users (id) on delete set null,
  is_admin boolean not null default false,
  -- Muted accounts can still watch and browse, just can't post chat.
  is_muted boolean not null default false,
  -- Optional cap/expiry on this user's own invite code. Both null =
  -- unlimited, never expires (the default for every account).
  invite_max_uses integer,
  invite_expires_at timestamptz,
  created_at timestamptz not null default now()
);

-- MIGRATION — run if arena_live_users already exists without these:
-- alter table arena_live_users add column if not exists is_muted boolean not null default false;
-- alter table arena_live_users add column if not exists invite_max_uses integer;
-- alter table arena_live_users add column if not exists invite_expires_at timestamptz;
-- alter table arena_live_users add column if not exists email text;
-- alter table arena_live_users add column if not exists google_id text unique;
-- alter table arena_live_users alter column password_hash drop not null;

create index if not exists idx_arena_live_users_invite_code
  on arena_live_users (invite_code);

create table if not exists arena_live_chat_messages (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references arena_live_matches (id) on delete cascade,
  user_id uuid references arena_live_users (id) on delete cascade,
  -- Snapshot of the sender's name at send time, so past messages don't
  -- change if they rename later.
  display_name text,
  message text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_arena_live_chat_messages_match_created
  on arena_live_chat_messages (match_id, created_at);

-- Which users are "following" which matches, for reminder badges/notifs.
create table if not exists arena_live_match_follows (
  user_id uuid not null references arena_live_users (id) on delete cascade,
  match_id uuid not null references arena_live_matches (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, match_id)
);

-- Live "X watching" counter. Each signed-in viewer's client pings this
-- every ~15s while the stream is actually on screen; the count is rows
-- seen in the last 30s, so someone who closes the tab drops off within
-- half a minute with no explicit "leave" event needed.
create table if not exists arena_live_match_presence (
  match_id uuid not null references arena_live_matches (id) on delete cascade,
  user_id uuid not null references arena_live_users (id) on delete cascade,
  last_seen timestamptz not null default now(),
  primary key (match_id, user_id)
);
create index if not exists idx_arena_live_match_presence_match
  on arena_live_match_presence (match_id, last_seen);

-- Homepage slider, managed entirely from the admin panel. Images can be
-- any source size — the frontend normalizes them to one display size.
create table if not exists arena_live_slides (
  id uuid primary key default gen_random_uuid(),
  image_url text not null,
  link_url text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_arena_live_slides_order
  on arena_live_slides (sort_order);

-- Free satellite TV channels ("fun" section) — movies, series, music,
-- news, sport, etc. Channels are m3u8-only (no embed iframes) — the admin
-- pastes the official direct .m3u8 link, plus up to two backup m3u8 links.
create table if not exists arena_live_channels (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null default 'other', -- movies | series | music | news | sport | other
  logo_url text,
  hls_url text,
  hls_url_backup text,
  hls_url_backup2 text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- MIGRATION — run if arena_live_channels already exists from before the
-- embed-code columns were dropped in favor of m3u8-only:
-- alter table arena_live_channels add column if not exists hls_url_backup text;
-- alter table arena_live_channels add column if not exists hls_url_backup2 text;

create index if not exists idx_arena_live_channels_category
  on arena_live_channels (category, sort_order);

-- Small generic key/value store for site-wide toggles — currently just
-- whether the Channels section is enabled (shows "Coming soon" when off).
create table if not exists arena_live_settings (
  key text primary key,
  value text
);

-- Server-side cache for the Results section (football-data.org API). The
-- free plan is rate-limited to 10 requests/minute, so we fetch once and
-- serve every visitor from this table until it goes stale.
create table if not exists arena_live_fd_cache (
  cache_key text primary key,
  payload jsonb not null,
  fetched_at timestamptz not null default now()
);

alter table arena_live_matches enable row level security;
alter table arena_live_users enable row level security;
alter table arena_live_chat_messages enable row level security;
alter table arena_live_slides enable row level security;
alter table arena_live_fd_cache enable row level security;
alter table arena_live_match_follows enable row level security;
alter table arena_live_match_presence enable row level security;
alter table arena_live_channels enable row level security;
alter table arena_live_settings enable row level security;


-- ---------------------------------------------------------------------
-- RATE LIMITING (login / register / chat / reports)
-- ---------------------------------------------------------------------
-- Safe to run on an existing database: everything is "if not exists" /
-- "or replace". Fixed-window counter, atomic via a single upsert.
create table if not exists arena_live_rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  count integer not null default 0
);
alter table arena_live_rate_limits enable row level security;

create or replace function arena_live_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns table (allowed boolean, retry_after integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
  v_start timestamptz;
begin
  insert into arena_live_rate_limits as r (key, window_start, count)
  values (p_key, now(), 1)
  on conflict (key) do update
    set count = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.count + 1 end,
        window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end
  returning r.count, r.window_start into v_count, v_start;

  -- Opportunistic cleanup so the table never grows unbounded.
  if random() < 0.01 then
    delete from arena_live_rate_limits where window_start < now() - interval '1 day';
  end if;

  return query select
    v_count <= p_limit,
    greatest(0, ceil(extract(epoch from (v_start + make_interval(secs => p_window_seconds) - now())))::integer);
end;
$$;
revoke all on function arena_live_rate_limit(text, integer, integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- CHAT REPORTS (users flag messages, admins review in /admin → Reports)
-- ---------------------------------------------------------------------
create table if not exists arena_live_chat_reports (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references arena_live_chat_messages (id) on delete cascade,
  reporter_id uuid not null references arena_live_users (id) on delete cascade,
  reason text,
  created_at timestamptz not null default now(),
  unique (message_id, reporter_id)
);
create index if not exists idx_arena_live_chat_reports_created
  on arena_live_chat_reports (created_at desc);
alter table arena_live_chat_reports enable row level security;


-- ---------------------------------------------------------------------
-- MIGRATION — run this block if you already had the wallet-based version
-- ---------------------------------------------------------------------
-- create table if not exists arena_live_users (
--   id uuid primary key default gen_random_uuid(),
--   username text not null unique,
--   password_hash text not null,
--   display_name text,
--   invite_code text not null unique,
--   invited_by uuid references arena_live_users (id) on delete set null,
--   is_admin boolean not null default false,
--   created_at timestamptz not null default now()
-- );
-- create index if not exists idx_arena_live_users_invite_code on arena_live_users (invite_code);
-- alter table arena_live_users enable row level security;
--
-- -- Chat moves from wallet addresses to user accounts.
-- alter table arena_live_chat_messages add column if not exists user_id uuid references arena_live_users (id) on delete cascade;
-- alter table arena_live_chat_messages alter column wallet_address drop not null;
--
-- -- Wallet/subscription tables are no longer used and can be dropped once
-- -- you're sure you don't need the old data:
-- -- drop table if exists arena_live_subscriptions;
-- -- drop table if exists arena_live_profiles;


-- ---------------------------------------------------------------------
-- MAKING YOURSELF ADMIN
-- ---------------------------------------------------------------------
-- There's no self-serve way to become admin (by design). Register your
-- account normally with the seed invite code, then run this once with
-- your username:
--
-- update arena_live_users set is_admin = true where username = 'YOUR_USERNAME';
--
-- Sign out and back in afterwards so the new role is written into your
-- session cookie.

-- Canonical taxonomy dictionaries (admin-managed).
-- sports: top-level sport types ("football"). leagues: competition names,
-- optionally tied to a sport. teams: club/national team names, optionally
-- tied to a league (league_id null = "any cup / unknown team"). Names here
-- are the single source of truth: the admin form offers them as choices so
-- "La Liga" / "laliga" / "Spain LaLiga" never fork into duplicate pages.
create table if not exists arena_live_sports (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists arena_live_leagues (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  sport_id uuid references arena_live_sports(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists arena_live_teams (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  league_id uuid references arena_live_leagues(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Telegram-hosted highlight clips (served via /video/[id] through the AWSL
-- worker). chunks_param = "file_id:size,..." consumed by /stream/video.
create table if not exists arena_live_videos (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  label text,
  source_url text,
  chunks_param text not null,
  total_size bigint not null default 0,
  parts integer not null default 1,
  content_type text not null default 'video/mp4',
  created_at timestamptz not null default now()
);
alter table arena_live_videos enable row level security;
create policy "public read videos"
  on arena_live_videos for select to anon, authenticated using (true);
-- writes: service role only (admin API)
