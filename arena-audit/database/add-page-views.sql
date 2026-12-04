-- Daily page-view counter (admin Stats tab)
create table if not exists arena_live_page_views (
  day date not null,
  path text not null,
  views bigint not null default 0,
  primary key (day, path)
);
alter table arena_live_page_views enable row level security;

-- Atomic increment (called from /api/track)
create or replace function bump_page_view(p_day date, p_path text)
returns void language sql as $$
  insert into arena_live_page_views (day, path, views)
  values (p_day, p_path, 1)
  on conflict (day, path)
  do update set views = arena_live_page_views.views + 1;
$$;
