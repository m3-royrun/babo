-- フレンドのお気に入り（全部のゲーム・端末で共通。だれを入れたかは本人にだけ返す）と、一覧の並び
create table public.friend_favs (
  user_id uuid not null references auth.users (id) on delete cascade,
  friend_id uuid not null references auth.users (id) on delete cascade,
  primary key (user_id, friend_id), check (user_id <> friend_id)
);
create index friend_favs_friend on public.friend_favs (friend_id);
alter table public.friend_favs enable row level security;
revoke all on public.friend_favs from public, anon, authenticated;
grant select, insert, update, delete on public.friend_favs to service_role;

-- お気に入りに入れる・外す
create function public.friend_fav(p_to uuid, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_on then
    if p_to is null or p_to = auth.uid() or not exists (select 1 from public.profiles p where p.user_id = p_to and not p.disabled) then raise exception 'not found'; end if;
    insert into public.friend_favs (user_id, friend_id) values (auth.uid(), p_to) on conflict do nothing;
  else
    delete from public.friend_favs where user_id = auth.uid() and friend_id = p_to;
  end if;
end $$;
revoke all on function public.friend_fav(uuid, boolean) from public, anon, authenticated;
grant execute on function public.friend_fav(uuid, boolean) to authenticated;

-- 一覧：オンラインの人 → 最後にいた時が新しい人の順で返す（時刻そのものは教えない。オンライン状態を隠している人は記録がないので最後）
create or replace function public.friend_list(p_game text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  perform private.friend_ok(p_game);
  return jsonb_build_object(
    'hide', exists (select 1 from public.friend_hide h where h.user_id = me),
    'list', coalesce((select jsonb_agg(jsonb_build_object('id', p.user_id, 'name', p.display_name,
        'on', s.user_id is not null, 'playing', coalesce(s.playing, false), 'game', case when private.can_app(s.game, me) then s.game end,
        'fav', v.user_id is not null, 'w', coalesce(g.w, 0), 'l', coalesce(g.l, 0), 'd', coalesce(g.d, 0))
        order by s.user_id is not null desc, case when s.user_id is null then o.at end desc nulls last, p.created_at)
      from public.profiles p
      left join public.friend_seen s on s.user_id = p.user_id and s.at > now() - interval '70 seconds'
        and not exists (select 1 from public.friend_hide h where h.user_id = p.user_id)
      left join public.friend_seen o on o.user_id = p.user_id and not exists (select 1 from public.friend_hide h where h.user_id = p.user_id)
      left join public.friend_favs v on v.user_id = me and v.friend_id = p.user_id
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
