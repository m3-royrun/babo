-- プレイ学習の送信（learn_put）に大きさの上限を足す
-- これまで：1回50件までだが、1件の大きさ・id の長さ・learn_games の件数に上限がなかった
--   → 招待したユーザーでも、改造したアプリから大きなデータを送るとデータベースがいっぱいになりうる
-- 上限（いまの実データの数倍の余裕）：
--   id：1〜60文字
--   learn_moves.data：1件 32KB まで（いまの最大は約8KB）
--   learn_games.data：1件 8KB まで（いまの最大は約0.4KB）
--   learn_games：1人 2000件まで（learn_moves は 2万手までのトリガーがすでにある）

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
    if not exists (select 1 from public.learn_games where user_id = u and id = k)
       and (select count(*) from public.learn_games where user_id = u) >= 2000 then
      raise exception 'learn limit reached' using errcode = '54000';
    end if;
    insert into public.learn_games (user_id, id, data, updated_at)
    values (u, k, x->'data', now())
    on conflict (user_id, id) do update set data = excluded.data, updated_at = now();
  end loop;
end $$;

revoke all on function public.learn_put(jsonb, jsonb) from public, anon;
grant execute on function public.learn_put(jsonb, jsonb) to authenticated;
