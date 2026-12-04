create table if not exists arena_live_feedback (
  id uuid primary key default gen_random_uuid(),
  -- null = guest (not signed in)
  user_id uuid references arena_live_users (id) on delete set null,
  -- Snapshot of the sender's name at submit time.
  display_name text,
  -- If the user is signed in we keep their account email; guests may leave one.
  email text,
  -- "bug" | "feature" | "channel" | "other"
  kind text not null default 'other',
  message text not null,
  -- rate-limit key: "u:<user_id>" for signed-in, "a:<hash(ip|ua)>" for guests
  client_key text not null default '',
  -- rough client origin captured server-side for abuse triage (no IPs of
  -- minors/personal tracking — just the country/ASN comes later if needed)
  created_at timestamptz not null default now()
);

create index if not exists idx_arena_live_feedback_created
  on arena_live_feedback (created_at desc);
