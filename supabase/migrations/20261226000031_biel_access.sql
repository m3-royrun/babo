-- びえるーむ：アプリを出す前に「非公開（ゲームを隠す）」にしておく（行がないゲームは公開中の扱いになるため）
insert into public.app_access (app, open, hidden) values ('biel', false, true) on conflict (app) do nothing;
