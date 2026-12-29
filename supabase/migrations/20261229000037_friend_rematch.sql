-- オンライン対戦の「もう一度対戦」：同じルームの2試合目からも、対戦回数に数える（p_no … そのルームで何試合目か）
-- 表はそのまま：1試合目の room はルームの番号、2試合目からは「ルームの番号と何試合目か」から作った番号にする
create function public.friend_result_no(p_game text, p_topic text, p_res text, p_no int) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); rid uuid; k uuid;
begin
  perform private.friend_ok(p_game);
  if p_topic is null or p_topic !~ '^[a-z]{2,20}-room:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' or p_res is null or p_res not in ('win', 'lose', 'draw')
     or p_no is null or p_no not between 1 and 999 then raise exception 'bad data'; end if;
  rid := split_part(p_topic, ':', 2)::uuid;
  k := case when p_no = 1 then rid else md5(rid::text || ':' || p_no)::uuid end;
  insert into public.friend_games (room, game, host, guest)
  select k, r.game, r.host, r.guest from private.friend_rooms r
   where r.game = p_game and r.id = rid and r.guest is not null and me in (r.host, r.guest)
  on conflict (room) do nothing;
  update public.friend_games f set
    host_res = case when f.host = me then coalesce(f.host_res, p_res) else f.host_res end,
    guest_res = case when f.guest = me then coalesce(f.guest_res, p_res) else f.guest_res end
  where f.room = k and f.game = p_game and me in (f.host, f.guest);
end $$;
revoke all on function public.friend_result_no(text, text, text, int) from public, anon, authenticated;
grant execute on function public.friend_result_no(text, text, text, int) to authenticated;
