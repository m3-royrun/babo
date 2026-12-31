-- 新しいゲーム「こじつけ総選挙」（debate）：最初は「非公開（ゲームを隠す）」。出す時は、管理者用ホームの公開スイッチで切り替える
insert into public.app_access (app, open, hidden) values ('debate', false, true) on conflict (app) do nothing;
