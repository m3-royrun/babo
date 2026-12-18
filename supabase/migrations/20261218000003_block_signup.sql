-- 勝手な登録（サインアップ）を止める
-- アカウントを作れるのは、管理者アプリ → Edge Function（admin-users）だけ。
-- その関数は app_metadata に invited = true を付けて作る（app_metadata は service role しか書けない）。
-- それ以外（アプリの外からのサインアップなど）で auth.users に行が入ろうとしたら断る。
create or replace function private.block_uninvited_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.raw_app_meta_data->>'invited', '') <> 'true' then
    raise exception 'signup is disabled (invite only)' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function private.block_uninvited_signup() from public, anon, authenticated;

drop trigger if exists block_uninvited_signup on auth.users;
create trigger block_uninvited_signup
  before insert on auth.users
  for each row execute function private.block_uninvited_signup();
