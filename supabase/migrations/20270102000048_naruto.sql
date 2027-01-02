-- 新しいゲーム「ナルトカード」（NARUTOカードゲームの対戦シミュレーター）
-- ホロビートと同じ形の表・関数・守りを、naruto_ の名前で別に作る。ほかのゲームの表の中身には触らない
-- カードの一覧は naruto_master、画像は master 置き場の naruto/img/

-- 0) 最初は「非公開（ゲームを隠す）」。出す時は、管理者用ホームの公開スイッチで切り替える
insert into public.app_access (app, open, hidden) values ('naruto', false, true) on conflict (app) do nothing;

-- 1) 表
do $$ declare t text; begin
  foreach t in array array['master','master_history','saves','dist_decks','changelog','play_log','rooms','learn'] loop
    execute format('create table public.%I (like public.%I including all)', 'naruto_' || t, 'horo_' || t);
    execute format('alter table public.%I enable row level security', 'naruto_' || t);
    execute format('revoke all on public.%I from public, anon, authenticated', 'naruto_' || t);
    execute format('grant select, insert, update, delete on public.%I to service_role', 'naruto_' || t);
  end loop;
end $$;
insert into public.naruto_master (id) values (1);
alter table public.naruto_master     add foreign key (updated_by) references auth.users(id) on delete set null;
alter table public.naruto_saves      add foreign key (user_id)    references auth.users(id) on delete cascade;
alter table public.naruto_dist_decks add foreign key (created_by) references auth.users(id) on delete set null;
alter table public.naruto_changelog  add foreign key (created_by) references auth.users(id) on delete set null;
alter table public.naruto_play_log   add foreign key (user_id)    references auth.users(id) on delete cascade;
alter table public.naruto_learn      add foreign key (user_id)    references auth.users(id) on delete cascade;
alter table public.naruto_rooms      add foreign key (host)       references auth.users(id) on delete cascade,
                                     add foreign key (guest)      references auth.users(id) on delete cascade;
grant select on public.naruto_dist_decks, public.naruto_changelog to authenticated;
create policy "naruto dist: members read active" on public.naruto_dist_decks for select to authenticated
  using (active and (select private.is_member()));
create policy "naruto log: members read published" on public.naruto_changelog for select to authenticated
  using (published and (select private.is_member()));

-- 2) 関数：ホロビートの定義から、名前だけ置きかえて作る。実行できるのはログインした人だけ
set local check_function_bodies = off;
do $$ declare f record; begin
  for f in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public','private') and p.proname like 'horo\_%'
  loop
    execute replace(replace(pg_get_functiondef(f.oid), 'horo_', 'naruto_'), 'horo-room:', 'naruto-room:');
  end loop;
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public','private') and p.proname like 'naruto\_%'
  loop
    execute format('revoke all on function %s from public, anon, service_role', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;

-- 3) Realtime：そのルームの2人だけが、そのチャンネルで送り・受け取りできる
create policy "naruto rooms: members receive" on realtime.messages for select to authenticated
  using (realtime.messages.extension in ('broadcast', 'presence') and (select private.naruto_room_member((select realtime.topic()))));
create policy "naruto rooms: members send" on realtime.messages for insert to authenticated
  with check (realtime.messages.extension in ('broadcast', 'presence') and (select private.naruto_room_member((select realtime.topic()))));

-- 4) フレンドと通知：ゲームの一覧に足す
create or replace view private.friend_rooms as
  select 'app'::text as game, r.id, r.code, r.host, r.guest, r.created_at from public.rooms r
  union all select 'horo', r.id, r.code, r.host, r.guest, r.created_at from public.horo_rooms r
  union all select 'niji', r.id, r.code, r.host, r.guest, r.created_at from public.niji_rooms r
  union all select 'autorica', r.id, r.code, r.host, r.guest, r.created_at from public.autorica_rooms r
  union all select 'naruto', r.id, r.code, r.host, r.guest, r.created_at from public.naruto_rooms r;
alter table public.push_subs drop constraint push_subs_mute_check;
alter table public.push_subs add constraint push_subs_mute_check check (mute <@ array['app', 'horo', 'niji', 'autorica', 'naruto']);
do $$ declare f regprocedure; d text; begin
  foreach f in array array['private.friend_ok(text)'::regprocedure, 'public.push_sub_app(text,text,boolean)'::regprocedure] loop
    d := pg_get_functiondef(f);
    if position('''niji'', ''autorica'')' in d) = 0 then raise exception 'not found in %', f; end if;
    execute replace(d, '''niji'', ''autorica'')', '''niji'', ''autorica'', ''naruto'')');
  end loop;
end $$;
