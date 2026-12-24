-- 氷点（開発だけのゲーム）：「今日の山」の点数くらべ。1日に1人1つ（いちばんいい点だけ残す）。14日より前は消す
-- 表は直接さわらせず、下の関数だけを通す。main（本番）には入れない
create table public.hyoten_daily (
  day        date not null,
  user_id    uuid not null references auth.users(id) on delete cascade,
  score      int not null check (score between 0 and 100000),
  won        boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (day, user_id)
);
create index hyoten_daily_user_idx on public.hyoten_daily (user_id);
alter table public.hyoten_daily enable row level security;
revoke all on public.hyoten_daily from public, anon, authenticated;
grant select, insert, update, delete on public.hyoten_daily to service_role;

create function public.hyoten_daily_put(p_day date, p_score int, p_won boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_day is null or abs(p_day - (now() at time zone 'Asia/Tokyo')::date) > 1 or p_score is null or p_score not between 0 and 100000 then raise exception 'bad data'; end if;
  insert into public.hyoten_daily (day, user_id, score, won) values (p_day, auth.uid(), p_score, coalesce(p_won, false))
  on conflict (day, user_id) do update set score = excluded.score, won = excluded.won, updated_at = now() where excluded.score > public.hyoten_daily.score;
  delete from public.hyoten_daily where day < (now() at time zone 'Asia/Tokyo')::date - 14;
end $$;
create function public.hyoten_daily_top(p_day date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('n', x.n, 's', x.score, 'w', x.won, 'me', x.me) order by x.score desc, x.updated_at), '[]'::jsonb)
    from (select left(coalesce(nullif(p.display_name, ''), p.login_id), 40) as n, d.score, d.won, d.updated_at, d.user_id = auth.uid() as me
          from public.hyoten_daily d join public.profiles p on p.user_id = d.user_id
          where d.day = p_day and not p.disabled order by d.score desc, d.updated_at limit 20) x);
end $$;
revoke all on function public.hyoten_daily_put(date, int, boolean), public.hyoten_daily_top(date) from public, anon, service_role;
grant execute on function public.hyoten_daily_put(date, int, boolean), public.hyoten_daily_top(date) to authenticated;
