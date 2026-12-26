-- まべるーむをやめたので、表・関数・ルール・公開スイッチの行を全部消す（0024 で作ったもの）。元には戻せない
-- アプリからまべるーむを外してから当てる。画像（master 置き場の marvel/img/）は SQL では消せないので、Supabase の Storage の画面から消す
drop policy if exists "marvel rooms: members receive" on realtime.messages;
drop policy if exists "marvel rooms: members send" on realtime.messages;
do $$ declare t text; f record; begin
  foreach t in array array['master','master_history','saves','dist_decks','changelog','play_log','rooms','learn'] loop
    execute format('drop table if exists public.%I', 'marvel_' || t);
  end loop;
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public','private') and p.proname like 'marvel\_%'
  loop
    execute format('drop function %s', f.sig);
  end loop;
end $$;
delete from public.app_access_users where app = 'marvel';
delete from public.app_access where app = 'marvel';
