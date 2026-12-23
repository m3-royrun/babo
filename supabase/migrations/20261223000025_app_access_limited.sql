-- 公開スイッチを3つに：非公開（open = false）・公開中（open = true）・限定公開（open = false かつ limited = true。選んだ人だけ入れる）
-- ユーザー側は今までどおり app_access_get（自分が入れないゲームの id）だけを見る。限定公開でも、選ばれていない人には非公開と同じ「調整中」になる
alter table public.app_access add column limited boolean not null default false;
alter table public.app_access add constraint app_access_mode check (not (open and limited));

create table public.app_access_users (
  app text not null references public.app_access (app) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  primary key (app, user_id)
);
create index app_access_users_user on public.app_access_users (user_id);
alter table public.app_access_users enable row level security;
revoke all on public.app_access_users from public, anon, authenticated;
grant select, insert, update, delete on public.app_access_users to service_role;

-- メンバー：自分が入れないゲームの id（なぜ入れないかは返さない）
create or replace function public.app_access_get() returns text[]
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((select array_agg(a.app order by a.app) from public.app_access a
    where not a.open and not (a.limited and exists (
      select 1 from public.app_access_users u where u.app = a.app and u.user_id = auth.uid()))), '{}');
end $$;

-- 管理者：いまの設定と、選べるユーザーの一覧
create function public.app_access_all() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'apps', coalesce((select jsonb_agg(jsonb_build_object('app', a.app,
      'mode', case when a.open then 'open' when a.limited then 'limited' else 'closed' end,
      'users', coalesce((select jsonb_agg(u.user_id) from public.app_access_users u where u.app = a.app), '[]'::jsonb)))
      from public.app_access a), '[]'::jsonb),
    'users', coalesce((select jsonb_agg(jsonb_build_object('id', p.user_id, 'login', p.login_id, 'name', p.display_name, 'role', p.role, 'disabled', p.disabled) order by p.created_at)
      from public.profiles p), '[]'::jsonb));
end $$;

-- 管理者：切り替える。p_users は限定公開で入れる人（null なら前に選んだ人のまま。非公開・公開中にしても、選んだ人は覚えておく）
create function public.app_access_put(p_app text, p_mode text, p_users uuid[] default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_app is null or p_app !~ '^[a-z]{2,20}$' or p_mode is null or p_mode not in ('open', 'closed', 'limited')
     or coalesce(array_length(p_users, 1), 0) > 500 then raise exception 'bad data'; end if;
  insert into public.app_access (app, open, limited, updated_at, updated_by)
  values (p_app, p_mode = 'open', p_mode = 'limited', now(), auth.uid())
  on conflict (app) do update set open = excluded.open, limited = excluded.limited, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
  if p_users is not null then
    delete from public.app_access_users where app = p_app;
    insert into public.app_access_users (app, user_id)
    select p_app, p.user_id from public.profiles p where p.user_id = any (p_users);
  end if;
  if p_mode = 'limited' and not exists (select 1 from public.app_access_users where app = p_app) then raise exception 'no users'; end if;
end $$;

-- 前の版の管理者用アプリのため、残しておく（公開中・非公開だけ）
create or replace function public.app_access_set(p_app text, p_open boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_open is null then raise exception 'bad data'; end if;
  perform public.app_access_put(p_app, case when p_open then 'open' else 'closed' end);
end $$;

revoke all on function public.app_access_get(), public.app_access_all(), public.app_access_put(text, text, uuid[]), public.app_access_set(text, boolean) from public, anon, service_role;
grant execute on function public.app_access_get(), public.app_access_all(), public.app_access_put(text, text, uuid[]), public.app_access_set(text, boolean) to authenticated;
