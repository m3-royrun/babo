-- ばぼるーむ：招待制。ログインできるのは profiles に行があり、止められていない人だけ
-- 役割は admin（マスタ更新・アカウント発行）と user（読むだけ）

create table public.profiles (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  login_id    text not null unique check (login_id ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null default '' check (char_length(display_name) <= 20),
  role        text not null default 'user' check (role in ('user','admin')),
  disabled    boolean not null default false,
  created_at  timestamptz not null default now()
);
alter table public.profiles enable row level security;

-- マスタの版：1行だけ。ユーザーアプリはこれを見て、変わっていたら cards.json を取り直す
create table public.master_meta (
  id          int primary key default 1 check (id = 1),
  version     bigint not null default 0,
  card_count  int not null default 0,
  sha256      text not null default '',
  updated_at  timestamptz not null default now(),
  updated_by  uuid references auth.users(id) on delete set null
);
alter table public.master_meta enable row level security;
insert into public.master_meta (id) values (1);

-- 判定用の関数（RLS の中で使う。search_path を固定して差し替えを防ぐ）
create or replace function public.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p
                 where p.user_id = (select auth.uid()) and not p.disabled);
$$;
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p
                 where p.user_id = (select auth.uid()) and not p.disabled and p.role = 'admin');
$$;
revoke all on function public.is_member() from public, anon;
revoke all on function public.is_admin()  from public, anon;
grant execute on function public.is_member() to authenticated;
grant execute on function public.is_admin()  to authenticated;

-- profiles：自分の行は読める。管理者は全員分を読める。書き込みは Edge Function（service role）だけ
create policy "profiles: read own" on public.profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy "profiles: admin reads all" on public.profiles for select to authenticated
  using ((select public.is_admin()));
revoke insert, update, delete on public.profiles from anon, authenticated;

-- master_meta：メンバーは読める。更新は管理者だけ
create policy "meta: members read" on public.master_meta for select to authenticated
  using ((select public.is_member()));
create policy "meta: admin updates" on public.master_meta for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
revoke insert, delete on public.master_meta from anon, authenticated;
revoke all on public.master_meta from anon;
revoke all on public.profiles from anon;

-- 版を上げるのは関数経由だけ（版番号は必ず1つずつ増える）
create or replace function public.bump_master(p_count int, p_sha text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_sha !~ '^[0-9a-f]{64}$' then raise exception 'bad sha'; end if;
  update public.master_meta
     set version = version + 1, card_count = greatest(p_count,0), sha256 = p_sha,
         updated_at = now(), updated_by = auth.uid()
   where id = 1 returning version into v;
  return v;
end $$;
revoke all on function public.bump_master(int,text) from public, anon;
grant execute on function public.bump_master(int,text) to authenticated;

-- マスタ置き場（非公開）：メンバーは読める、管理者だけ書ける
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('master','master',false, 20971520, array['application/json','image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "master: members read" on storage.objects for select to authenticated
  using (bucket_id = 'master' and (select public.is_member()));
create policy "master: admin insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'master' and (select public.is_admin()));
create policy "master: admin update" on storage.objects for update to authenticated
  using (bucket_id = 'master' and (select public.is_admin()))
  with check (bucket_id = 'master' and (select public.is_admin()));
create policy "master: admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'master' and (select public.is_admin()));
