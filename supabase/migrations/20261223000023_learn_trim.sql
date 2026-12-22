-- プレイ学習（ばぼるーむ）：いっぱいになったら、古い記録から自動で消す
-- これまで：1人2万手で受け付けを止めていた（新しい記録が入らなくなる）。全員分の上限はなかった
-- これから：
--   1手ごとの記録（learn_moves）：1人 5,000手・全員で 20,000手まで（約50MB）。こえたら古いものから消す
--   試合ごとの累計（learn_games）：1人 2,000試合まで。こえたら古いものから消す
-- 毎回消すと重いので、200手（累計は20試合）こえるまで待ってから、上限の数まで減らす
-- ほろるーむ・にじるーむは、はじめから「1人500試合・古いものから消す」になっている

create function private.learn_trim(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.learn_moves where user_id = p_user) > 5200 then
    delete from public.learn_moves m using (
      select user_id, id from public.learn_moves where user_id = p_user order by created_at desc, id desc offset 5000
    ) o where m.user_id = o.user_id and m.id = o.id;
  end if;
  if (select count(*) from public.learn_moves) > 20200 then
    delete from public.learn_moves m using (
      select user_id, id from public.learn_moves order by created_at desc, user_id, id desc offset 20000
    ) o where m.user_id = o.user_id and m.id = o.id;
  end if;
  if (select count(*) from public.learn_games where user_id = p_user) > 2020 then
    delete from public.learn_games g using (
      select user_id, id from public.learn_games where user_id = p_user order by updated_at desc, id desc offset 2000
    ) o where g.user_id = o.user_id and g.id = o.id;
  end if;
end $$;
revoke all on function private.learn_trim(uuid) from public, anon, authenticated;

drop trigger learn_limit on public.learn_moves;
drop function private.learn_limit();

create or replace function public.learn_put(p_moves jsonb, p_games jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare x jsonb; u uuid := auth.uid(); k text;
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  if jsonb_typeof(coalesce(p_moves, '[]')) <> 'array' or jsonb_typeof(coalesce(p_games, '[]')) <> 'array'
     or jsonb_array_length(coalesce(p_moves, '[]')) + jsonb_array_length(coalesce(p_games, '[]')) > 50 then
    raise exception 'bad data';
  end if;
  for x in select * from jsonb_array_elements(coalesce(p_moves, '[]')) loop
    k := x->>'id';
    if k is null or char_length(k) < 1 or char_length(k) > 60
       or jsonb_typeof(x->'data') is distinct from 'object'
       or octet_length((x->'data')::text) > 32768 then
      raise exception 'bad data';
    end if;
    insert into public.learn_moves (user_id, id, game_id, data)
    values (u, k, left(coalesce(x->>'game_id', ''), 60), x->'data')
    on conflict (user_id, id) do update set data = excluded.data, game_id = excluded.game_id;
  end loop;
  for x in select * from jsonb_array_elements(coalesce(p_games, '[]')) loop
    k := x->>'id';
    if k is null or char_length(k) < 1 or char_length(k) > 60
       or jsonb_typeof(x->'data') is distinct from 'object'
       or octet_length((x->'data')::text) > 8192 then
      raise exception 'bad data';
    end if;
    insert into public.learn_games (user_id, id, data, updated_at)
    values (u, k, x->'data', now())
    on conflict (user_id, id) do update set data = excluded.data, updated_at = now();
  end loop;
  perform private.learn_trim(u);
end $$;
revoke all on function public.learn_put(jsonb, jsonb) from public, anon;
grant execute on function public.learn_put(jsonb, jsonb) to authenticated;
