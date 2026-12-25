-- 公開スイッチに「限定公開（ゲームを隠す）」を足す：limited = true かつ hidden = true。選ばれていない人のアプリには、そのゲームを出さない
alter table public.app_access add column hidden boolean not null default false;
alter table public.app_access add constraint app_access_hidden check (limited or not hidden);

-- メンバー：自分が入れないゲームの id。隠すゲームは「hide:id」も足す（前の版のアプリは読み飛ばして「調整中」になる）
create or replace function public.app_access_get() returns text[]
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((select array_agg(x.v order by x.v) from public.app_access a
    cross join lateral (select a.app as v union all select 'hide:' || a.app where a.hidden) x
    where not a.open and not (a.limited and exists (
      select 1 from public.app_access_users u where u.app = a.app and u.user_id = auth.uid()))), '{}');
end $$;

-- 管理者：いまの設定と、選べるユーザーの一覧
create or replace function public.app_access_all() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'apps', coalesce((select jsonb_agg(jsonb_build_object('app', a.app,
      'mode', case when a.open then 'open' when a.hidden then 'hidden' when a.limited then 'limited' else 'closed' end,
      'users', coalesce((select jsonb_agg(u.user_id) from public.app_access_users u where u.app = a.app), '[]'::jsonb)))
      from public.app_access a), '[]'::jsonb),
    'users', coalesce((select jsonb_agg(jsonb_build_object('id', p.user_id, 'login', p.login_id, 'name', p.display_name, 'role', p.role, 'disabled', p.disabled) order by p.created_at)
      from public.profiles p), '[]'::jsonb));
end $$;

-- 管理者：切り替える。p_mode の hidden は「限定公開（ゲームを隠す）」。入れる人は limited と共通
create or replace function public.app_access_put(p_app text, p_mode text, p_users uuid[] default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_app is null or p_app !~ '^[a-z]{2,20}$' or p_mode is null or p_mode not in ('open', 'closed', 'limited', 'hidden')
     or coalesce(array_length(p_users, 1), 0) > 500 then raise exception 'bad data'; end if;
  insert into public.app_access (app, open, limited, hidden, updated_at, updated_by)
  values (p_app, p_mode = 'open', p_mode in ('limited', 'hidden'), p_mode = 'hidden', now(), auth.uid())
  on conflict (app) do update set open = excluded.open, limited = excluded.limited, hidden = excluded.hidden, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
  if p_users is not null then
    delete from public.app_access_users where app = p_app;
    insert into public.app_access_users (app, user_id)
    select p_app, p.user_id from public.profiles p where p.user_id = any (p_users);
  end if;
  if p_mode in ('limited', 'hidden') and not exists (select 1 from public.app_access_users where app = p_app) then raise exception 'no users'; end if;
end $$;
