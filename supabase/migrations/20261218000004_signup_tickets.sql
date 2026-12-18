-- 勝手な登録を止める仕組みの作り直し
-- Supabase はアカウントを作ったあとで app_metadata を付けるため、invited のしるしでは見分けられなかった。
-- かわりに「発行チケット」を使う：Edge Function（service role）が作る直前にチケットを置き、
-- auth.users に行が入るとき、同じメールのチケットがあれば使って消し、なければ断る。
-- チケットの表は RLS を有効にしてポリシーを置かないので、ログインした人も匿名の人も読み書きできない。
create table if not exists public.signup_tickets (
  email      text primary key,
  expires_at timestamptz not null default now() + interval '2 minutes'
);
alter table public.signup_tickets enable row level security;
revoke all on public.signup_tickets from anon, authenticated;

create or replace function private.block_uninvited_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.signup_tickets
   where email = lower(new.email) and expires_at > now();
  if not found then
    raise exception 'signup is disabled (invite only)' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function private.block_uninvited_signup() from public, anon, authenticated;
