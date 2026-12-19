-- 対戦のログ：だれが・どのモードで・いつ対戦したか（結果も）。管理者用アプリの「ログ」タブで見る
-- 書くのは本人の分だけ（関数 play_start / play_end）、読むのは管理者だけ（play_stats / play_recent）。表は直接さわらせない
create table public.play_log (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  mode       text not null check (mode in ('cpu', 'hot', 'duo', 'online')),
  result     text check (result in ('win', 'lose', 'draw', 'p1', 'p2')),
  started_at timestamptz not null default now(),
  ended_at   timestamptz
);
create index play_log_user_started on public.play_log (user_id, started_at desc);
create index play_log_started on public.play_log (started_at desc);
alter table public.play_log enable row level security;
grant all on public.play_log to service_role;
revoke all on public.play_log from anon, authenticated;

-- 対戦を始めた：1人1日300件まで（いたずら防止）
create or replace function public.play_start(p_mode text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_mode not in ('cpu', 'hot', 'duo', 'online') then raise exception 'bad data'; end if;
  if (select count(*) from public.play_log
       where user_id = auth.uid() and started_at > now() - interval '1 day') >= 300 then
    raise exception 'play limit reached' using errcode = '54000';
  end if;
  insert into public.play_log (mode) values (p_mode) returning id into v;
  return v;
end $$;

-- 対戦が終わった：自分の行で、まだ終わっていないものだけ
create or replace function public.play_end(p_id uuid, p_result text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.play_log
     set result = case when p_result in ('win', 'lose', 'draw', 'p1', 'p2') then p_result end,
         ended_at = now()
   where id = p_id and user_id = auth.uid() and ended_at is null;
end $$;

-- 管理者：人ごと・モードごとの回数（p_days 日以内。0 なら全部）
create or replace function public.play_stats(p_days int) returns table (
  login_id text, display_name text, mode text, games bigint, finished bigint, wins bigint, last_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select coalesce(p.login_id, ''), coalesce(p.display_name, ''), l.mode,
         count(*), count(l.ended_at), count(*) filter (where l.result = 'win'), max(l.started_at)
    from public.play_log l left join public.profiles p on p.user_id = l.user_id
   where private.is_admin()
     and (coalesce(p_days, 0) <= 0 or l.started_at > now() - make_interval(days => least(p_days, 3650)))
   group by 1, 2, 3
   order by 1, 3;
$$;

-- 管理者：新しい順の対戦（p_limit 件まで。最大200）
create or replace function public.play_recent(p_limit int) returns table (
  login_id text, display_name text, mode text, result text, started_at timestamptz, ended_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select coalesce(p.login_id, ''), coalesce(p.display_name, ''), l.mode, l.result, l.started_at, l.ended_at
    from public.play_log l left join public.profiles p on p.user_id = l.user_id
   where private.is_admin()
   order by l.started_at desc
   limit least(greatest(coalesce(p_limit, 50), 1), 200);
$$;

revoke all on function public.play_start(text), public.play_end(uuid, text), public.play_stats(int), public.play_recent(int)
  from public, anon;
grant execute on function public.play_start(text), public.play_end(uuid, text), public.play_stats(int), public.play_recent(int)
  to authenticated;
