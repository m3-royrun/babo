-- バックアップ（1人1つ・上書き）と、表示名を自分で変える機能
-- 表は直接さわらせず、下の関数だけを通す（本人の行しか読み書きできない）

create table public.backups (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null,
  source     text not null check (source in ('app', 'admin')),
  bytes      int not null check (bytes between 1 and 5242880),
  updated_at timestamptz not null default now()
);
alter table public.backups enable row level security;
-- ポリシーは作らない：API から直接は読めも書けもしない。下の関数（本人確認つき）だけが使える
revoke all on public.backups from public, anon, authenticated;
grant select, insert, update, delete on public.backups to service_role;

-- 保存：前回のバックアップを上書きする
create or replace function public.save_backup(p_data jsonb, p_source text) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare n int; t timestamptz;
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_source not in ('app', 'admin') then raise exception 'bad source'; end if;
  if p_source = 'admin' and not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if jsonb_typeof(p_data) <> 'object' or jsonb_typeof(p_data->'decks') <> 'array' or jsonb_typeof(p_data->'recs') <> 'array' then
    raise exception 'bad data';
  end if;
  n := octet_length(p_data::text);
  if n > 5242880 then raise exception 'too large'; end if;
  insert into public.backups (user_id, data, source, bytes, updated_at)
  values (auth.uid(), p_data, p_source, n, now())
  on conflict (user_id) do update
    set data = excluded.data, source = excluded.source, bytes = excluded.bytes, updated_at = excluded.updated_at
  returning updated_at into t;
  return t;
end $$;

-- いつ・どこから保存したか（中身は返さない。起動時の確認用）
create or replace function public.backup_info() returns table (updated_at timestamptz, source text, bytes int)
language sql stable security definer set search_path = '' as $$
  select b.updated_at, b.source, b.bytes from public.backups b
   where b.user_id = auth.uid() and private.is_member();
$$;

-- 中身を読む（本人の分だけ）
create or replace function public.load_backup() returns jsonb
language sql stable security definer set search_path = '' as $$
  select b.data from public.backups b
   where b.user_id = auth.uid() and private.is_member();
$$;

-- 表示名を自分で変える（1〜20文字。制御文字と < > は消す）
create or replace function public.set_display_name(p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  v := btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]<>]', '', 'g'));
  if char_length(v) < 1 or char_length(v) > 20 then raise exception 'bad name'; end if;
  update public.profiles set display_name = v where user_id = auth.uid();
  return v;
end $$;

revoke all on function public.save_backup(jsonb, text), public.backup_info(), public.load_backup(), public.set_display_name(text)
  from public, anon;
grant execute on function public.save_backup(jsonb, text), public.backup_info(), public.load_backup(), public.set_display_name(text)
  to authenticated;
