-- 管理者用「ユーザー」：各ユーザーの最終バックアップ日時を見られるようにする
-- 返すのは日時・どこから保存したか・大きさだけ（バックアップの中身は返さない）。管理者だけ
create or replace function public.backup_times() returns table (user_id uuid, updated_at timestamptz, source text, bytes int)
language sql stable security definer set search_path = '' as $$
  select b.user_id, b.updated_at, b.source, b.bytes
    from public.backups b
   where private.is_admin();
$$;

revoke all on function public.backup_times() from public, anon;
grant execute on function public.backup_times() to authenticated;
