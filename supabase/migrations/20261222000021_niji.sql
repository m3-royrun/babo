-- にじるーむ（NIJISANJI 7 Colors Card Game ＝ にじなな の対戦シミュレーター）
-- ほろるーむ（0018・0019）と同じ形の表・関数・守りを、niji_ の名前で別に作る。ほろるーむ・ばぼるーむの表には触らない
--   niji_master・niji_master_history・niji_saves   カードの一覧（版つき）・公開の控え・デッキと対戦記録
--   niji_dist_decks・niji_changelog・niji_play_log・niji_rooms・niji_learn   配布・更新履歴・ログ・ルーム・プレイ学習
-- カード画像は master 置き場（非公開・管理者だけ書ける）の niji/img/

-- 1) 表（形・初期値・確かめ方を写す。外部キーは写らないので付け直す）
do $$ declare t text; begin
  foreach t in array array['master','master_history','saves','dist_decks','changelog','play_log','rooms','learn'] loop
    execute format('create table public.%I (like public.%I including all)', 'niji_' || t, 'horo_' || t);
    execute format('alter table public.%I enable row level security', 'niji_' || t);
    execute format('revoke all on public.%I from public, anon, authenticated', 'niji_' || t);
    execute format('grant select, insert, update, delete on public.%I to service_role', 'niji_' || t);
  end loop;
end $$;
insert into public.niji_master (id) values (1);
alter table public.niji_master     add foreign key (updated_by) references auth.users(id) on delete set null;
alter table public.niji_saves      add foreign key (user_id)    references auth.users(id) on delete cascade;
alter table public.niji_dist_decks add foreign key (created_by) references auth.users(id) on delete set null;
alter table public.niji_changelog  add foreign key (created_by) references auth.users(id) on delete set null;
alter table public.niji_play_log   add foreign key (user_id)    references auth.users(id) on delete cascade;
alter table public.niji_learn      add foreign key (user_id)    references auth.users(id) on delete cascade;
alter table public.niji_rooms      add foreign key (host)       references auth.users(id) on delete cascade,
                                   add foreign key (guest)      references auth.users(id) on delete cascade;
-- メンバーは「配布中のデッキ」と「公開した更新履歴」だけを読める。ほかは関数だけを通す
grant select on public.niji_dist_decks, public.niji_changelog to authenticated;
create policy "niji dist: members read active" on public.niji_dist_decks for select to authenticated
  using (active and (select private.is_member()));
create policy "niji log: members read published" on public.niji_changelog for select to authenticated
  using (published and (select private.is_member()));

-- 2) 関数：ほろるーむの定義から、名前だけ置きかえて作る（中の確かめ方は同じ）。実行できるのはログインした人だけ
set local check_function_bodies = off;
do $$ declare f record; begin
  for f in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public','private') and p.proname like 'horo\_%'
  loop
    execute replace(replace(pg_get_functiondef(f.oid), 'horo_', 'niji_'), 'horo-room:', 'niji-room:');
  end loop;
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public','private') and p.proname like 'niji\_%'
  loop
    execute format('revoke all on function %s from public, anon, service_role', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;

-- 3) Realtime：そのルームの2人だけが、そのチャンネルで送り・受け取りできる
create policy "niji rooms: members receive" on realtime.messages for select to authenticated
  using (realtime.messages.extension in ('broadcast', 'presence') and (select private.niji_room_member((select realtime.topic()))));
create policy "niji rooms: members send" on realtime.messages for insert to authenticated
  with check (realtime.messages.extension in ('broadcast', 'presence') and (select private.niji_room_member((select realtime.topic()))));
