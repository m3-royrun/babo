-- スマホへの通知を、アプリごとに受け取る・受け取らないを選べるようにする（端末ごと。mute … 受け取らないゲーム）
alter table public.push_subs add column mute text[] not null default '{}' check (mute <@ array['app', 'horo', 'niji', 'autorica']);

-- 同じ端末を別の人が使う時は、選び直し（全部受け取る）にする
create or replace function public.push_sub_put(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  -- 送り先は、ブラウザの会社の通知サーバーだけ
  if p_endpoint is null or p_endpoint !~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)/' then raise exception 'bad data'; end if;
  insert into public.push_subs as s (endpoint, user_id, p256dh, auth) values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
    mute = case when s.user_id = excluded.user_id then s.mute else '{}' end;
  delete from public.push_subs s where s.user_id = auth.uid() and s.endpoint not in
    (select x.endpoint from public.push_subs x where x.user_id = auth.uid() order by (x.endpoint = p_endpoint) desc, x.created_at desc limit 10);
end $$;

-- 1つのアプリの通知を、この端末で受け取る（p_on）・受け取らない。いまの「受け取らないゲーム」を返す（p_game がなければ、見るだけ）
create function public.push_sub_app(p_endpoint text, p_game text default null, p_on boolean default true) returns text[]
language plpgsql security definer set search_path = '' as $$
declare r text[];
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_game is not null and p_game not in ('app', 'horo', 'niji', 'autorica') then raise exception 'bad data'; end if;
  if p_game is not null then
    update public.push_subs s set mute = case when coalesce(p_on, true) then array_remove(s.mute, p_game) else array_append(array_remove(s.mute, p_game), p_game) end
     where s.endpoint = p_endpoint and s.user_id = auth.uid();
  end if;
  select s.mute into r from public.push_subs s where s.endpoint = p_endpoint and s.user_id = auth.uid();
  if not found then raise exception 'no sub'; end if;
  return r;
end $$;
revoke all on function public.push_sub_app(text, text, boolean) from public, anon, authenticated, service_role;
grant execute on function public.push_sub_app(text, text, boolean) to authenticated;

-- 誘いを知らせる端末から、そのゲームを受け取らない端末をのぞく
create or replace function public.push_take_invite(p_from uuid, p_to uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i record;
begin
  update public.friend_invites f set pushed_at = now()
   where f.from_id = p_from and f.to_id = p_to and f.created_at > now() - interval '2 minutes'
     and (f.pushed_at is null or (f.pushed_at < f.created_at and f.pushed_at < now() - interval '20 seconds'))
     and private.can_app(f.game, p_from) and private.can_app(f.game, p_to)
  returning f.game, f.code into i;
  if not found then return null; end if;
  if exists (select 1 from public.friend_seen s where s.user_id = p_to and s.at > now() - interval '25 seconds') then return null; end if;
  return jsonb_build_object('game', i.game, 'code', i.code, 'name', (select p.display_name from public.profiles p where p.user_id = p_from),
    'subs', coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      from public.push_subs s where s.user_id = p_to and not i.game = any (s.mute)), '[]'::jsonb));
end $$;
