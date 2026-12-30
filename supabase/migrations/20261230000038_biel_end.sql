-- 嘘つきのリボンをやめたので、公開スイッチの行を消す（ゲームのデータは端末の中だけで、サーバーには残っていない）
delete from public.app_access_users where app = 'biel';
delete from public.app_access where app = 'biel';
