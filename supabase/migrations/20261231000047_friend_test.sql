-- テスト用のアカウントを、フレンドの一覧に出さない（管理者にだけ出す）
create table private.friend_test (user_id uuid primary key references public.profiles(user_id) on delete cascade);
alter table private.friend_test enable row level security;
revoke all on private.friend_test from public, anon, authenticated;
insert into private.friend_test (user_id) select user_id from public.profiles where login_id = 'tester';

create or replace function public.friend_list(p_game text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); adm boolean := private.is_admin();
begin
  perform private.friend_ok(p_game);
  return jsonb_build_object(
    'hide', exists (select 1 from public.friend_hide h where h.user_id = me),
    'list', coalesce((select jsonb_agg(jsonb_build_object('id', p.user_id, 'name', p.display_name,
        'on', s.user_id is not null, 'playing', coalesce(s.playing, false), 'game', case when private.can_app(s.game, me) then s.game end,
        'fav', v.user_id is not null, 'w', coalesce(g.w, 0), 'l', coalesce(g.l, 0), 'd', coalesce(g.d, 0), 'n', coalesce(n.n, '{}'::jsonb))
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
      left join lateral (
        select jsonb_object_agg(y.game, y.c) n from (
          select f.game, count(*) c from public.friend_games f
          where ((f.host = me and f.guest = p.user_id) or (f.guest = me and f.host = p.user_id))
            and coalesce(f.host_res, f.guest_res) is not null
            and (f.host_res is null or f.guest_res is null or (f.host_res, f.guest_res) in (('win', 'lose'), ('lose', 'win'), ('draw', 'draw')))
          group by f.game) y
        where private.can_app(y.game, me)) n on true
      where p.user_id <> me and private.can_app(p_game, p.user_id)
        and (adm or not exists (select 1 from private.friend_test t where t.user_id = p.user_id))), '[]'::jsonb),
    'decks', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'from', p.display_name, 'name', d.name, 'data', d.data) order by d.created_at desc)
      from public.friend_decks d join public.profiles p on p.user_id = d.from_id where d.to_id = me and d.game = p_game), '[]'::jsonb));
end $$;
