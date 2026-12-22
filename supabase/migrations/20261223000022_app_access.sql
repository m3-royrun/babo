-- 各ゲームの公開スイッチ（管理者用アプリの「設定」で切り替える）
-- open = false のゲームは、ユーザー用のアプリで「○○は現在調整中です」と出して開けないようにする。行が無いゲームは「公開中」
-- app … build.mjs のアプリの id（app＝バボカ・horo・niji・autorica）
create table public.app_access (
  app text primary key check (app ~ '^[a-z]{2,20}$'),
  open boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
alter table public.app_access enable row level security;
revoke all on public.app_access from public, anon, authenticated;
grant select, insert, update, delete on public.app_access to service_role;

-- メンバー：いま止まっているゲームの id
create function public.app_access_get() returns text[]
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((select array_agg(a.app order by a.app) from public.app_access a where not a.open), '{}');
end $$;

-- 管理者：切り替える
create function public.app_access_set(p_app text, p_open boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_app is null or p_app !~ '^[a-z]{2,20}$' or p_open is null then raise exception 'bad data'; end if;
  insert into public.app_access (app, open, updated_at, updated_by) values (p_app, p_open, now(), auth.uid())
  on conflict (app) do update set open = excluded.open, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
end $$;

revoke all on function public.app_access_get(), public.app_access_set(text, boolean) from public, anon, service_role;
grant execute on function public.app_access_get(), public.app_access_set(text, boolean) to authenticated;
