-- 権限をはっきり書く（本番用プロジェクトは、新しい表に自動で権限が付かない設定だったため）
-- 読める行・書ける行は RLS で絞っている。ここでは「その操作をしてよいか」だけを決める
grant select on public.profiles to authenticated;
grant select, update on public.master_meta to authenticated;
grant select, insert, update, delete on public.profiles, public.master_meta, public.signup_tickets to service_role;
-- 使わない強い権限は外す（TRUNCATE には RLS が効かないため）
revoke truncate, references, trigger on public.profiles, public.master_meta, public.signup_tickets from anon, authenticated;
