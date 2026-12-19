-- ドロボーにゃんこのセーブデータ（1人1つ・上書き）
-- ばぼるーむと同じアカウント（profiles に行があり止められていない人）だけが使える
-- 表は直接さわらせず、下の関数だけを通す（本人の行しか読み書きできない）

create table public.nyanko_saves (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null,
  bytes      int not null check (bytes between 1 and 65536),
  updated_at timestamptz not null default now()
);
alter table public.nyanko_saves enable row level security;
-- ポリシーは作らない：API から直接は読めも書けもしない
revoke all on public.nyanko_saves from public, anon, authenticated;
grant select, insert, update, delete on public.nyanko_saves to service_role;

-- 保存（上書き）。中身の形と大きさを確かめる（細かい値の確かめはアプリの sanitize() が読み込み時にもう一度行う）
create or replace function public.nyanko_save(p_data jsonb) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare n int; t timestamptz;
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  if jsonb_typeof(p_data) <> 'object' then raise exception 'bad data'; end if;
  n := octet_length(p_data::text);
  if n > 65536 then raise exception 'too large'; end if;
  insert into public.nyanko_saves (user_id, data, bytes, updated_at)
  values (auth.uid(), p_data, n, now())
  on conflict (user_id) do update
    set data = excluded.data, bytes = excluded.bytes, updated_at = excluded.updated_at
  returning updated_at into t;
  return t;
end $$;

-- 読み出し（本人の分だけ。なければ null）
create or replace function public.nyanko_load() returns jsonb
language sql stable security definer set search_path = '' as $$
  select s.data from public.nyanko_saves s
   where s.user_id = auth.uid() and private.is_member();
$$;

revoke all on function public.nyanko_save(jsonb), public.nyanko_load() from public, anon, service_role;
grant execute on function public.nyanko_save(jsonb), public.nyanko_load() to authenticated;
