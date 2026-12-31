-- 氷点・おばけ横丁をやめたので、記録・ログ・関数・公開スイッチの行を全部消す（アプリを消したあとに当てる）
drop function if exists public.hyoten_records(), public.hyoten_play_start(text), public.hyoten_play_end(uuid, text), public.hyoten_play_stats(int), public.hyoten_play_recent(int), public.hyoten_save(jsonb), public.hyoten_load(), public.obake_save(jsonb), public.obake_load();
drop table if exists public.hyoten_play_log, public.hyoten_saves, public.obake_saves;
delete from public.app_access_users where app in ('hyoten', 'obake');
delete from public.app_access where app in ('hyoten', 'obake');
