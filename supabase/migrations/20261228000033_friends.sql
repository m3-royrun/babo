-- フレンド（アカウントのある人は、はじめから全員フレンド）：いまいるか・対戦に誘う・デッキを送る・戦績
-- 表は直接さわらせず、下の関数（friend_○○）だけを通す。p_game … app（ばぼるーむ）・horo・niji・autorica
-- そのゲームに入れない人（公開スイッチ）は一覧に出さず、入れないゲームの名前も教えない

-- オンライン状態を隠す人（行がある人だけ）
create table public.friend_hide (user_id uuid primary key references auth.users (id) on delete cascade);
-- いまいる人。隠している人は、行そのものを作らない
create table public.friend_seen (
  user_id uuid primary key references auth.users (id) on delete cascade,
  game text not null, playing boolean not null default false, at timestamptz not null default now()
);
create table public.friend_invites (
  from_id uuid not null references auth.users (id) on delete cascade,
  to_id uuid not null references auth.users (id) on delete cascade,
  game text not null, code text not null, created_at timestamptz not null default now(),
  primary key (from_id, to_id)
);
create index friend_invites_to on public.friend_invites (to_id);
create table public.friend_decks (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references auth.users (id) on delete cascade,
  to_id uuid not null references auth.users (id) on delete cascade,
  game text not null, name text not null check (char_length(name) between 1 and 40),
  data jsonb not null check (octet_length(data::text) < 12000), created_at timestamptz not null default now()
);
create index friend_decks_to on public.friend_decks (to_id, game);
create index friend_decks_from on public.friend_decks (from_id);
-- オンライン対戦の結果。ルーム1つ＝1試合。2人がそれぞれ自分の結果を送り、食いちがう時は数えない
create table public.friend_games (
  room uuid primary key, game text not null,
  host uuid not null references auth.users (id) on delete cascade,
  guest uuid not null references auth.users (id) on delete cascade,
  host_res text check (host_res in ('win', 'lose', 'draw')), guest_res text check (guest_res in ('win', 'lose', 'draw')),
  at timestamptz not null default now()
);
create index friend_games_host on public.friend_games (host, game);
create index friend_games_guest on public.friend_games (guest, game);

alter table public.friend_hide enable row level security;
alter table public.friend_seen enable row level security;
alter table public.friend_invites enable row level security;
alter table public.friend_decks enable row level security;
alter table public.friend_games enable row level security;
revoke all on public.friend_hide, public.friend_seen, public.friend_invites, public.friend_decks, public.friend_games from public, anon, authenticated;
grant select, insert, update, delete on public.friend_hide, public.friend_seen, public.friend_invites, public.friend_decks, public.friend_games to service_role;

-- その人が、そのゲームに入れるか（停止中のアカウントは入れない。公開スイッチの行がないゲームは公開中）
create function private.can_app(p_app text, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.user_id = p_user and not p.disabled)
     and not exists (select 1 from public.app_access a where a.app = p_app and not a.open
       and not (a.limited and exists (select 1 from public.app_access_users u where u.app = a.app and u.user_id = p_user)));
$$;
create function private.friend_ok(p_game text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_game is null or p_game not in ('app', 'horo', 'niji', 'autorica') then raise exception 'bad data'; end if;
  if not private.can_app(p_game, auth.uid()) then raise exception 'forbidden' using errcode = '42501'; end if;
end $$;
-- 全部のゲームのルーム
create view private.friend_rooms as
  select 'app'::text as game, r.id, r.code, r.host, r.guest, r.created_at from public.rooms r
  union all select 'horo', r.id, r.code, r.host, r.guest, r.created_at from public.horo_rooms r
  union all select 'niji', r.id, r.code, r.host, r.guest, r.created_at from public.niji_rooms r
  union all select 'autorica', r.id, r.code, r.host, r.guest, r.created_at from public.autorica_rooms r;
revoke all on private.friend_rooms from public, anon, authenticated;

-- 開いている間、20秒ごとに呼ぶ：いることを知らせて、届いている誘いと、届いたデッキの数を受け取る
create function public.friend_tick(p_game text, p_playing boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); hid boolean;
begin
  perform private.friend_ok(p_game);
  hid := exists (select 1 from public.friend_hide h where h.user_id = me);
  if not hid then
    insert into public.friend_seen (user_id, game, playing, at) values (me, p_game, coalesce(p_playing, false), now())
    on conflict (user_id) do update set game = excluded.game, playing = excluded.playing, at = excluded.at;
  end if;
  return jsonb_build_object('hide', hid,
    'inv', coalesce((select jsonb_agg(jsonb_build_object('from', i.from_id, 'name', p.display_name, 'game', i.game, 'code', i.code) order by i.created_at desc)
      from public.friend_invites i
      join public.profiles p on p.user_id = i.from_id and not p.disabled
      join private.friend_rooms r on r.game = i.game and r.code = i.code and r.host = i.from_id and r.created_at > now() - interval '30 minutes'
      where i.to_id = me and (r.guest is null or r.guest = me) and private.can_app(i.game, me)), '[]'::jsonb),
    'decks', (select count(*) from public.friend_decks d where d.to_id = me and d.game = p_game));
end $$;

-- 一覧
create function public.friend_list(p_game text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  perform private.friend_ok(p_game);
  return jsonb_build_object(
    'hide', exists (select 1 from public.friend_hide h where h.user_id = me),
    'list', coalesce((select jsonb_agg(jsonb_build_object('id', p.user_id, 'name', p.display_name,
        'on', s.user_id is not null, 'playing', coalesce(s.playing, false), 'game', case when private.can_app(s.game, me) then s.game end,
        'w', coalesce(g.w, 0), 'l', coalesce(g.l, 0), 'd', coalesce(g.d, 0)) order by p.created_at)
      from public.profiles p
      left join public.friend_seen s on s.user_id = p.user_id and s.at > now() - interval '70 seconds'
        and not exists (select 1 from public.friend_hide h where h.user_id = p.user_id)
      left join lateral (
        select count(*) filter (where x.r = 'win') w, count(*) filter (where x.r = 'lose') l, count(*) filter (where x.r = 'draw') d
        from (select case when f.host_res is not null and f.guest_res is not null
                       and (f.host_res, f.guest_res) not in (('win', 'lose'), ('lose', 'win'), ('draw', 'draw')) then null
                     when f.host = me then coalesce(f.host_res, case f.guest_res when 'win' then 'lose' when 'lose' then 'win' else f.guest_res end)
                     else coalesce(f.guest_res, case f.host_res when 'win' then 'lose' when 'lose' then 'win' else f.host_res end) end as r
              from public.friend_games f
              where f.game = p_game and ((f.host = me and f.guest = p.user_id) or (f.guest = me and f.host = p.user_id))) x) g on true
      where p.user_id <> me and private.can_app(p_game, p.user_id)), '[]'::jsonb),
    'decks', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'from', p.display_name, 'name', d.name, 'data', d.data) order by d.created_at desc)
      from public.friend_decks d join public.profiles p on p.user_id = d.from_id where d.to_id = me and d.game = p_game), '[]'::jsonb));
end $$;

-- オンライン状態を隠す・見せる
create function public.friend_set_hide(p_hide boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_hide then
    insert into public.friend_hide (user_id) values (auth.uid()) on conflict do nothing;
    delete from public.friend_seen where user_id = auth.uid();
  else
    delete from public.friend_hide where user_id = auth.uid();
  end if;
end $$;

-- 対戦に誘う（自分が作って待っているルームだけ）
create function public.friend_invite(p_game text, p_to uuid, p_code text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.friend_ok(p_game);
  if p_to is null or p_to = auth.uid() or not private.can_app(p_game, p_to) then raise exception 'not found'; end if;
  if not exists (select 1 from private.friend_rooms r where r.game = p_game and r.code = p_code and r.host = auth.uid() and r.guest is null) then raise exception 'no room'; end if;
  delete from public.friend_invites where created_at < now() - interval '30 minutes';
  insert into public.friend_invites (from_id, to_id, game, code) values (auth.uid(), p_to, p_game, p_code)
  on conflict (from_id, to_id) do update set game = excluded.game, code = excluded.code, created_at = now();
end $$;
-- 届いた誘いを消す（参加した・ことわった）
create function public.friend_invite_del(p_from uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.friend_invites where from_id = p_from and to_id = auth.uid();
end $$;

-- デッキを送る（受け取っていないデッキは、同じ相手へ5個まで・1人に50個まで）
create function public.friend_deck_send(p_game text, p_to uuid, p_name text, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.friend_ok(p_game);
  if p_game = 'autorica' or p_to is null or p_to = auth.uid() or not private.can_app(p_game, p_to) then raise exception 'not found'; end if;
  if p_name is null or btrim(p_name) = '' or char_length(p_name) > 40 or p_data is null or jsonb_typeof(p_data) <> 'object'
     or jsonb_typeof(p_data -> 'cards') is distinct from 'object' or octet_length(p_data::text) >= 12000 then raise exception 'bad data'; end if;
  perform pg_advisory_xact_lock(hashtext('friend_deck:' || p_to::text));
  if (select count(*) from public.friend_decks where to_id = p_to and from_id = auth.uid()) >= 5
     or (select count(*) from public.friend_decks where to_id = p_to) >= 50 then raise exception 'full'; end if;
  insert into public.friend_decks (from_id, to_id, game, name, data) values (auth.uid(), p_to, p_game, btrim(p_name), p_data);
end $$;
-- 届いたデッキを消す（受け取った・いらない）
create function public.friend_deck_done(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.friend_decks where id = p_id and to_id = auth.uid();
end $$;

-- オンライン対戦の結果を送る（そのルームの親か子だけ。1人1回）。相手が先に送っていれば、ルームが消えたあとでも送れる
create function public.friend_result(p_game text, p_topic text, p_res text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); rid uuid;
begin
  perform private.friend_ok(p_game);
  if p_topic is null or p_topic !~ '^[a-z]{2,20}-room:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' or p_res is null or p_res not in ('win', 'lose', 'draw') then raise exception 'bad data'; end if;
  rid := split_part(p_topic, ':', 2)::uuid;
  insert into public.friend_games (room, game, host, guest)
  select r.id, r.game, r.host, r.guest from private.friend_rooms r
   where r.game = p_game and r.id = rid and r.guest is not null and me in (r.host, r.guest)
  on conflict (room) do nothing;
  update public.friend_games f set
    host_res = case when f.host = me then coalesce(f.host_res, p_res) else f.host_res end,
    guest_res = case when f.guest = me then coalesce(f.guest_res, p_res) else f.guest_res end
  where f.room = rid and f.game = p_game and me in (f.host, f.guest);
end $$;

revoke all on function private.can_app(text, uuid), private.friend_ok(text) from public, anon, authenticated;
revoke all on function public.friend_tick(text, boolean), public.friend_list(text), public.friend_set_hide(boolean), public.friend_invite(text, uuid, text), public.friend_invite_del(uuid),
  public.friend_deck_send(text, uuid, text, jsonb), public.friend_deck_done(uuid), public.friend_result(text, text, text) from public, anon, service_role;
grant execute on function public.friend_tick(text, boolean), public.friend_list(text), public.friend_set_hide(boolean), public.friend_invite(text, uuid, text), public.friend_invite_del(uuid),
  public.friend_deck_send(text, uuid, text, jsonb), public.friend_deck_done(uuid), public.friend_result(text, text, text) to authenticated;
