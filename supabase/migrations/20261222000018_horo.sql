-- ほろるーむ（ホロビートカードゲームの対戦シミュレーター。開発用だけで使う）
-- ばぼるーむと同じアカウント（profiles に行があり止められていない人）だけが使える
--   horo_master          カードの一覧（1行だけ・版つき）。読むのはメンバー、書くのは管理者
--   horo_master_history  公開する前の版の控え（新しい20版まで。もしもの時に SQL で戻す）
--   horo_saves           デッキと対戦記録（1人1つ・上書き。本人の分だけ）
-- 表は直接さわらせず、下の関数だけを通す
-- カード画像は、いまの master 置き場（非公開・メンバーだけ読める・管理者だけ書ける）の horo/img/ に置く

create table public.horo_master (
  id         int primary key default 1 check (id = 1),
  version    bigint not null default 0,
  data       jsonb not null default '{"cards":{},"decks":[]}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
insert into public.horo_master (id) values (1);
create table public.horo_master_history (
  version  bigint primary key,
  data     jsonb not null,
  saved_at timestamptz not null default now()
);
create table public.horo_saves (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null,
  bytes      int not null check (bytes between 1 and 2097152),
  updated_at timestamptz not null default now()
);
create index horo_master_updated_by_idx on public.horo_master (updated_by);

-- ポリシーは作らない：API から直接は読めも書けもしない
alter table public.horo_master enable row level security;
alter table public.horo_master_history enable row level security;
alter table public.horo_saves enable row level security;
revoke all on public.horo_master, public.horo_master_history, public.horo_saves from public, anon, authenticated;
grant select, insert, update, delete on public.horo_master, public.horo_master_history, public.horo_saves to service_role;

-- カードの一覧を読む。手元の版（p_have）と同じなら、中身は返さない
create function public.horo_master_get(p_have bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m public.horo_master;
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into m from public.horo_master where id = 1;
  return jsonb_build_object('version', m.version, 'data', case when m.version is distinct from p_have then m.data end);
end $$;

-- カードの一覧を公開する（管理者だけ）。p_base は手元の版。ほかの端末で先に公開されていたら conflict
create function public.horo_master_put(p_base bigint, p_data jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare m public.horo_master;
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if jsonb_typeof(p_data) is distinct from 'object' or jsonb_typeof(p_data->'cards') is distinct from 'object'
     or jsonb_typeof(p_data->'decks') is distinct from 'array' then raise exception 'bad data'; end if;
  if octet_length(p_data::text) > 5242880 then raise exception 'too large'; end if;
  select * into m from public.horo_master where id = 1 for update;
  if m.version is distinct from p_base then raise exception 'conflict'; end if;
  insert into public.horo_master_history (version, data) values (m.version, m.data) on conflict (version) do nothing;
  delete from public.horo_master_history where version <= m.version - 20;
  update public.horo_master set version = m.version + 1, data = p_data, updated_at = now(), updated_by = auth.uid() where id = 1;
  return m.version + 1;
end $$;

-- デッキと対戦記録の保存（上書き）と読み出し。本人の分だけ
create function public.horo_save(p_data jsonb) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare n int; t timestamptz;
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  if jsonb_typeof(p_data) is distinct from 'object' or jsonb_typeof(p_data->'decks') is distinct from 'array'
     or jsonb_typeof(p_data->'recs') is distinct from 'array' then raise exception 'bad data'; end if;
  n := octet_length(p_data::text);
  if n > 2097152 then raise exception 'too large'; end if;
  insert into public.horo_saves (user_id, data, bytes, updated_at) values (auth.uid(), p_data, n, now())
  on conflict (user_id) do update set data = excluded.data, bytes = excluded.bytes, updated_at = excluded.updated_at
  returning updated_at into t;
  return t;
end $$;
create function public.horo_load() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select s.data from public.horo_saves s where s.user_id = auth.uid());
end $$;

revoke all on function public.horo_master_get(bigint), public.horo_master_put(bigint, jsonb), public.horo_save(jsonb), public.horo_load() from public, anon, service_role;
grant execute on function public.horo_master_get(bigint), public.horo_master_put(bigint, jsonb), public.horo_save(jsonb), public.horo_load() to authenticated;
