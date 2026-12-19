-- 開発用と本番用の権限をそろえる：本番用と同じく、関数の実行権限を service_role に自動で付けない
-- （開発用だけ、作った関数に service_role の実行権限が自動で付いていた。アプリも Edge Function も関数を service_role で呼ばないので外す）
revoke execute on all functions in schema public, private from service_role;
alter default privileges in schema public revoke execute on functions from service_role;
alter default privileges in schema private revoke execute on functions from service_role;
