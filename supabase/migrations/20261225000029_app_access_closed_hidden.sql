-- 公開スイッチに「非公開（ゲームを隠す）」を足す：limited = false かつ hidden = true。だれも入れず、一覧にも出ない
-- （メンバー向けの app_access_get は、hidden なら「hide:id」も返すので、そのままで使える）
alter table public.app_access drop constraint app_access_hidden;
alter table public.app_access add constraint app_access_hidden check (not (open and hidden));

-- 管理者：いまの設定と、選べるユーザーの一覧
create or replace function public.app_access_all() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  return jsonb_build_object(
    'apps', coalesce((select jsonb_agg(jsonb_build_object('app', a.app,
      'mode', case when a.open then 'open' when a.limited and a.hidden then 'hidden' when a.limited then 'limited' when a.hidden then 'closed_hidden' else 'closed' end,
      'users', coalesce((select jsonb_agg(u.user_id) from public.app_access_users u where u.app = a.app), '[]'::jsonb)))
      from public.app_access a), '[]'::jsonb),
    'users', coalesce((select jsonb_agg(jsonb_build_object('id', p.user_id, 'login', p.login_id, 'name', p.display_name, 'role', p.role, 'disabled', p.disabled) order by p.created_at)
      from public.profiles p), '[]'::jsonb));
end $$;

-- 管理者：切り替える。p_mode … open 公開中／closed 非公開／closed_hidden 非公開（ゲームを隠す）／limited 限定公開／hidden 限定公開（ゲームを隠す）
create or replace function public.app_access_put(p_app text, p_mode text, p_users uuid[] default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_app is null or p_app !~ '^[a-z]{2,20}$' or p_mode is null or p_mode not in ('open', 'closed', 'limited', 'hidden', 'closed_hidden')
     or coalesce(array_length(p_users, 1), 0) > 500 then raise exception 'bad data'; end if;
  insert into public.app_access (app, open, limited, hidden, updated_at, updated_by)
  values (p_app, p_mode = 'open', p_mode in ('limited', 'hidden'), p_mode in ('hidden', 'closed_hidden'), now(), auth.uid())
  on conflict (app) do update set open = excluded.open, limited = excluded.limited, hidden = excluded.hidden, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
  if p_users is not null then
    delete from public.app_access_users where app = p_app;
    insert into public.app_access_users (app, user_id)
    select p_app, p.user_id from public.profiles p where p.user_id = any (p_users);
  end if;
  if p_mode in ('limited', 'hidden') and not exists (select 1 from public.app_access_users where app = p_app) then raise exception 'no users'; end if;
end $$;

-- ねこるーむ・ひょてるーむ・ろくるーむは、はじめは「非公開（ゲームを隠す）」（行がないゲームは公開中の扱いになるため、アプリを出す前に当てる）
-- もう管理者用ホームで選んである環境では、その設定のまま変えない
insert into public.app_access (app, open, hidden) values ('nyanko', false, true), ('hyoten', false, true), ('rokkoku', false, true)
on conflict (app) do nothing;
