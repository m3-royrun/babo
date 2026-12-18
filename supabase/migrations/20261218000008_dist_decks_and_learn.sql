-- 1) デッキの配布：管理者が置いたデッキを、ユーザーのアプリが開いたときに受け取る
create table public.dist_decks (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 40),
  data       jsonb not null check (octet_length(data::text) < 20000),
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid()
);
alter table public.dist_decks enable row level security;
create policy "dist: members read active" on public.dist_decks for select to authenticated
  using (active and (select private.is_member()));
create policy "dist: admin reads all" on public.dist_decks for select to authenticated
  using ((select private.is_admin()));
create policy "dist: admin insert" on public.dist_decks for insert to authenticated
  with check ((select private.is_admin()));
create policy "dist: admin update" on public.dist_decks for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "dist: admin delete" on public.dist_decks for delete to authenticated
  using ((select private.is_admin()));
grant select, insert, update, delete on public.dist_decks to authenticated;
grant all on public.dist_decks to service_role;
revoke all on public.dist_decks from anon;
revoke truncate, references, trigger on public.dist_decks from authenticated;

-- 2) プレイ学習：「学習に使う」にした対戦の、人が選んだ手と盤面
--    書けるのは本人の行だけ。読めるのは本人と管理者。消せるのは本人（一手戻し）と管理者（学習後の片付け）
create table public.learn_moves (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id         text not null check (id ~ '^[A-Za-z0-9_+\-.~:@]{1,190}$'),
  game_id    text not null check (char_length(game_id) <= 60),
  data       jsonb not null check (octet_length(data::text) < 300000),
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);
create table public.learn_games (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id         text not null check (id ~ '^[A-Za-z0-9_+\-.~:@]{1,190}$'),
  data       jsonb not null check (octet_length(data::text) < 20000),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index learn_moves_created on public.learn_moves (created_at);
alter table public.learn_moves enable row level security;
alter table public.learn_games enable row level security;

create policy "lm: own insert" on public.learn_moves for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_member()));
create policy "lm: own update" on public.learn_moves for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and (select private.is_member()));
create policy "lm: own or admin read" on public.learn_moves for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "lm: own or admin delete" on public.learn_moves for delete to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

create policy "lg: own insert" on public.learn_games for insert to authenticated
  with check (user_id = (select auth.uid()) and (select private.is_member()));
create policy "lg: own update" on public.learn_games for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and (select private.is_member()));
create policy "lg: own or admin read" on public.learn_games for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));
create policy "lg: own or admin delete" on public.learn_games for delete to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

grant select, insert, update, delete on public.learn_moves, public.learn_games to authenticated;
grant all on public.learn_moves, public.learn_games to service_role;
revoke all on public.learn_moves, public.learn_games from anon;
revoke truncate, references, trigger on public.learn_moves, public.learn_games from authenticated;

-- 1人あたりの手数の上限（ためすぎ・いたずら防止）。超えたら古い記録が消されるまで受け付けない
create or replace function private.learn_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.learn_moves where user_id = new.user_id) >= 20000 then
    raise exception 'learn limit reached' using errcode = '54000';
  end if;
  return new;
end $$;
revoke all on function private.learn_limit() from public, anon, authenticated;
create trigger learn_limit before insert on public.learn_moves
  for each row execute function private.learn_limit();
