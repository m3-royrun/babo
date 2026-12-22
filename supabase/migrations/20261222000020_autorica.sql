-- おとるーむ（オートリカの対戦シミュレーター）。いまは開発用だけに当てる
-- ばぼるーむと同じアカウント（profiles に行があり止められていない人）だけが使える
--   autorica_master          カードの一覧（1行だけ・版つき）。読むのはメンバー、書くのは管理者
--   autorica_master_history  公開する前の版の控え（新しい20版まで）
--   autorica_saves           対戦記録（1人1つ・上書き。本人の分だけ）
--   autorica_changelog・autorica_play_log・autorica_rooms  ばぼるーむの同じ役割の表と同じ形
-- 表は直接さわらせず、関数だけを通す。カード画像は master 置き場（非公開・管理者だけ書ける）の autorica/img/

create table public.autorica_master (
  id         int primary key default 1 check (id = 1),
  version    bigint not null default 0,
  data       jsonb not null default '{"cards":{}}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
insert into public.autorica_master (id) values (1);
create table public.autorica_master_history (
  version  bigint primary key,
  data     jsonb not null,
  saved_at timestamptz not null default now()
);
create table public.autorica_saves (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null,
  bytes      int not null check (bytes between 1 and 2097152),
  updated_at timestamptz not null default now()
);
create index autorica_master_updated_by_idx on public.autorica_master (updated_by);
create table public.autorica_changelog (like public.changelog including all);
create table public.autorica_play_log  (like public.play_log  including all);
create table public.autorica_rooms     (like public.rooms     including all);
alter table public.autorica_changelog add foreign key (created_by) references auth.users(id) on delete set null;
alter table public.autorica_play_log  add foreign key (user_id)    references auth.users(id) on delete cascade;
alter table public.autorica_rooms     add foreign key (host)       references auth.users(id) on delete cascade,
                                      add foreign key (guest)      references auth.users(id) on delete cascade;

do $$ declare t text; begin
  foreach t in array array['autorica_master','autorica_master_history','autorica_saves','autorica_changelog','autorica_play_log','autorica_rooms'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;
-- メンバーが直接読めるのは「公開した更新履歴」だけ
grant select on public.autorica_changelog to authenticated;
create policy "autorica log: members read published" on public.autorica_changelog for select to authenticated
  using (published and (select private.is_member()));

-- カードの一覧を読む。手元の版（p_have）と同じなら、中身は返さない
create function public.autorica_master_get(p_have bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare m public.autorica_master;
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  select * into m from public.autorica_master where id = 1;
  return jsonb_build_object('version', m.version, 'data', case when m.version is distinct from p_have then m.data end);
end $$;
-- カードの一覧を公開する（管理者だけ）。p_base は手元の版。ほかの端末で先に公開されていたら conflict
create function public.autorica_master_put(p_base bigint, p_data jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare m public.autorica_master;
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if jsonb_typeof(p_data) is distinct from 'object' or jsonb_typeof(p_data->'cards') is distinct from 'object' then raise exception 'bad data'; end if;
  if octet_length(p_data::text) > 524288 then raise exception 'too large'; end if;
  select * into m from public.autorica_master where id = 1 for update;
  if m.version is distinct from p_base then raise exception 'conflict'; end if;
  insert into public.autorica_master_history (version, data) values (m.version, m.data) on conflict (version) do nothing;
  delete from public.autorica_master_history where version <= m.version - 20;
  update public.autorica_master set version = m.version + 1, data = p_data, updated_at = now(), updated_by = auth.uid() where id = 1;
  return m.version + 1;
end $$;
-- 対戦記録の保存（上書き）と読み出し。本人の分だけ
create function public.autorica_save(p_data jsonb) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare n int; t timestamptz;
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  if jsonb_typeof(p_data) is distinct from 'object' or jsonb_typeof(p_data->'recs') is distinct from 'array' then raise exception 'bad data'; end if;
  n := octet_length(p_data::text);
  if n > 2097152 then raise exception 'too large'; end if;
  insert into public.autorica_saves (user_id, data, bytes, updated_at) values (auth.uid(), p_data, n, now())
  on conflict (user_id) do update set data = excluded.data, bytes = excluded.bytes, updated_at = excluded.updated_at
  returning updated_at into t;
  return t;
end $$;
create function public.autorica_load() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select s.data from public.autorica_saves s where s.user_id = auth.uid());
end $$;
create function public.autorica_save_times() returns table (user_id uuid, updated_at timestamptz, source text, bytes int)
language sql stable security definer set search_path = '' as $$
  select s.user_id, s.updated_at, 'app', s.bytes from public.autorica_saves s where private.is_admin();
$$;

-- 更新履歴・対戦のログ・ルームの関数：ばぼるーむの定義から、名前だけ置きかえて作る（0019 と同じやり方）
do $$ declare f record; d text; begin
  for f in select p.oid, n.nspname, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname in ('log_add','log_all','log_set','log_del','play_start','play_end','play_stats','play_recent','create_room','join_room','close_room'))
       or (n.nspname = 'private' and p.proname = 'room_member')
  loop
    d := pg_get_functiondef(f.oid);
    d := replace(d, 'FUNCTION ' || f.nspname || '.' || f.proname || '(', 'FUNCTION ' || f.nspname || '.autorica_' || f.proname || '(');
    d := replace(d, 'public.changelog', 'public.autorica_changelog');
    d := replace(d, 'public.play_log', 'public.autorica_play_log');
    d := replace(d, ' rooms.code', ' autorica_rooms.code');
    d := replace(d, 'public.rooms', 'public.autorica_rooms');
    d := replace(d, 'babo-room:', 'autorica-room:');
    execute d;
  end loop;
end $$;

-- 実行できるのはログインした人だけ
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public','private') and p.proname like 'autorica\_%'
  loop
    execute format('revoke all on function %s from public, anon, service_role', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;

-- Realtime：そのルームの2人だけが、そのチャンネルで送り・受け取りできる
create policy "autorica rooms: members receive" on realtime.messages for select to authenticated
  using (realtime.messages.extension in ('broadcast', 'presence') and (select private.autorica_room_member((select realtime.topic()))));
create policy "autorica rooms: members send" on realtime.messages for insert to authenticated
  with check (realtime.messages.extension in ('broadcast', 'presence') and (select private.autorica_room_member((select realtime.topic()))));
