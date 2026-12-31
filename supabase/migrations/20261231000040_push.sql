-- スマホへの通知（対戦の誘い）：どの端末に送るかを覚える。送るのは Edge Function の push（service_role）だけ
-- 表は直接さわらせず、下の関数だけを通す。通知を送る鍵は、はじめて使う時に push が作り、private に置く（アプリにもリポジトリにも出さない）

create table public.push_subs (
  endpoint text primary key check (char_length(endpoint) between 20 and 1000),
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,40}$'),
  created_at timestamptz not null default now(), tested_at timestamptz
);
create index push_subs_user on public.push_subs (user_id);
alter table public.push_subs enable row level security;
revoke all on public.push_subs from public, anon, authenticated;
grant select, insert, update, delete on public.push_subs to service_role;

create table private.push_keys (id int primary key default 1 check (id = 1), pub text not null, jwk jsonb not null);
alter table private.push_keys enable row level security;
revoke all on private.push_keys from public, anon, authenticated;

-- 同じ誘いで何度も通知しないための控え
alter table public.friend_invites add column pushed_at timestamptz;

-- この端末に通知を送ってよい（1人10台まで。同じ端末で別の人が使う時は、その人の物になる）
create function public.push_sub_put(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  -- 送り先は、ブラウザの会社の通知サーバーだけ
  if p_endpoint is null or p_endpoint !~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)/' then raise exception 'bad data'; end if;
  insert into public.push_subs (endpoint, user_id, p256dh, auth) values (p_endpoint, auth.uid(), p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth;
  delete from public.push_subs s where s.user_id = auth.uid() and s.endpoint not in
    (select x.endpoint from public.push_subs x where x.user_id = auth.uid() order by (x.endpoint = p_endpoint) desc, x.created_at desc limit 10);
end $$;
-- 通知を止める（この端末の分だけ）
create function public.push_sub_del(p_endpoint text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.push_subs where endpoint = p_endpoint and user_id = auth.uid();
end $$;

-- ここから下は、Edge Function だけが使う
-- 誘いの通知を1回分だけ取り出す：いま誘ったばかりの物だけ。同じ相手には20秒に1回まで。相手がアプリを開いて見ている時は送らない（画面にお知らせが出るため）
create function public.push_take_invite(p_from uuid, p_to uuid) returns jsonb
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
    'subs', coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)) from public.push_subs s where s.user_id = p_to), '[]'::jsonb));
end $$;
-- 自分の端末に、ためしの通知（10秒に1回まで）
create function public.push_take_test(p_user uuid, p_endpoint text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record;
begin
  update public.push_subs x set tested_at = now()
   where x.endpoint = p_endpoint and x.user_id = p_user and (x.tested_at is null or x.tested_at < now() - interval '10 seconds')
     and exists (select 1 from public.profiles p where p.user_id = p_user and not p.disabled)
  returning x.endpoint, x.p256dh, x.auth into s;
  if not found then return null; end if;
  return jsonb_build_array(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth));
end $$;
-- もう使われていない端末を消す
create function public.push_sub_gone(p_endpoint text) returns void
language sql security definer set search_path = '' as $$ delete from public.push_subs where endpoint = p_endpoint; $$;
-- 通知を送る鍵（なければ、いまの物を入れる。先に入っていれば、そちらを返す）
create function public.push_key(p_pub text default null, p_jwk jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_pub is not null and p_jwk is not null then insert into private.push_keys (pub, jwk) values (p_pub, p_jwk) on conflict do nothing; end if;
  return (select jsonb_build_object('pub', k.pub, 'jwk', k.jwk) from private.push_keys k);
end $$;

revoke all on function public.push_sub_put(text, text, text), public.push_sub_del(text), public.push_take_invite(uuid, uuid), public.push_take_test(uuid, text),
  public.push_sub_gone(text), public.push_key(text, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.push_sub_put(text, text, text), public.push_sub_del(text) to authenticated;
grant execute on function public.push_take_invite(uuid, uuid), public.push_take_test(uuid, text), public.push_sub_gone(text), public.push_key(text, jsonb) to service_role;
