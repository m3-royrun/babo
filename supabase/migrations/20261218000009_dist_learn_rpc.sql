-- 配布デッキとプレイ学習の書き込み・管理者の読み出しを、本人確認つきの関数に寄せる
-- （ほかの機能と同じく、アプリからは表を直接書き換えない。iPhone の Safari で表への直接の書き込みが届かなかったため）

-- ---------- 配布デッキ（管理者だけ） ----------
create or replace function public.dist_add(p_name text, p_data jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; n text;
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  n := btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]<>]', '', 'g'));
  if char_length(n) < 1 then n := '無題'; end if;
  if jsonb_typeof(p_data) <> 'object' or jsonb_typeof(p_data->'cards') <> 'object' then raise exception 'bad data'; end if;
  insert into public.dist_decks (name, data) values (left(n, 40), p_data) returning id into v;
  return v;
end $$;
create or replace function public.dist_all() returns table (id uuid, name text, active boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select d.id, d.name, d.active, d.created_at from public.dist_decks d
   where private.is_admin() order by d.created_at desc;
$$;
create or replace function public.dist_set(p_id uuid, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.dist_decks set active = p_active where id = p_id;
end $$;
create or replace function public.dist_del(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.dist_decks where id = p_id;
end $$;

-- ---------- プレイ学習（書くのは本人の分だけ） ----------
-- p_moves / p_games：[{ "id": ..., "game_id": ..., "data": {...} }, ...]（1回に50件まで）
create or replace function public.learn_put(p_moves jsonb, p_games jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare x jsonb; u uuid := auth.uid();
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  if jsonb_typeof(coalesce(p_moves, '[]')) <> 'array' or jsonb_typeof(coalesce(p_games, '[]')) <> 'array'
     or jsonb_array_length(coalesce(p_moves, '[]')) + jsonb_array_length(coalesce(p_games, '[]')) > 50 then
    raise exception 'bad data';
  end if;
  for x in select * from jsonb_array_elements(coalesce(p_moves, '[]')) loop
    insert into public.learn_moves (user_id, id, game_id, data)
    values (u, x->>'id', left(coalesce(x->>'game_id', ''), 60), x->'data')
    on conflict (user_id, id) do update set data = excluded.data, game_id = excluded.game_id;
  end loop;
  for x in select * from jsonb_array_elements(coalesce(p_games, '[]')) loop
    insert into public.learn_games (user_id, id, data, updated_at)
    values (u, x->>'id', x->'data', now())
    on conflict (user_id, id) do update set data = excluded.data, updated_at = now();
  end loop;
end $$;
create or replace function public.learn_del(p_ids text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.learn_moves where user_id = auth.uid() and id = any(p_ids);
end $$;

-- ---------- プレイ学習（管理者：全員分を読む・片付ける） ----------
create or replace function public.learn_games_all() returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select g.data || jsonb_build_object('by', coalesce(p.login_id, ''))
    from public.learn_games g left join public.profiles p on p.user_id = g.user_id
   where private.is_admin() order by g.updated_at;
$$;
create or replace function public.learn_moves_page(p_offset int, p_limit int) returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select m.data from public.learn_moves m
   where private.is_admin()
   order by m.created_at, m.user_id, m.id
   offset greatest(p_offset, 0) limit least(greatest(p_limit, 1), 500);
$$;
create or replace function public.learn_purge() returns bigint
language plpgsql security definer set search_path = '' as $$
declare n bigint;
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.learn_moves where true;
  get diagnostics n = row_count;
  return n;
end $$;

revoke all on function public.dist_add(text, jsonb), public.dist_all(), public.dist_set(uuid, boolean), public.dist_del(uuid),
  public.learn_put(jsonb, jsonb), public.learn_del(text[]), public.learn_games_all(), public.learn_moves_page(int, int), public.learn_purge()
  from public, anon;
grant execute on function public.dist_add(text, jsonb), public.dist_all(), public.dist_set(uuid, boolean), public.dist_del(uuid),
  public.learn_put(jsonb, jsonb), public.learn_del(text[]), public.learn_games_all(), public.learn_moves_page(int, int), public.learn_purge()
  to authenticated;

-- 表への直接の書き込みは閉じる（読むのは配布デッキの一覧だけ。RLS つき）
revoke insert, update, delete on public.dist_decks, public.learn_moves, public.learn_games from authenticated;
revoke select on public.learn_moves, public.learn_games from authenticated;
