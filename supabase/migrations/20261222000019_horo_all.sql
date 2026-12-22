-- ほろるーむに、ばぼるーむと同じ機能を足す：配布デッキ・更新履歴・対戦のログ・オンライン対戦のルーム・プレイ学習
-- ばぼるーむの表には触らず、同じ形の表と関数を horo_ の名前で別に作る
-- （表は like で写し、関数はいまの定義の「名前」だけを置きかえて作る。中の確かめ方はばぼるーむと同じ）

-- 1) 表
create table public.horo_dist_decks (like public.dist_decks including all);
create table public.horo_changelog  (like public.changelog  including all);
create table public.horo_play_log   (like public.play_log   including all);
create table public.horo_rooms      (like public.rooms      including all);
alter table public.horo_dist_decks add foreign key (created_by) references auth.users(id) on delete set null;
alter table public.horo_changelog  add foreign key (created_by) references auth.users(id) on delete set null;
alter table public.horo_play_log   add foreign key (user_id)    references auth.users(id) on delete cascade;
alter table public.horo_rooms      add foreign key (host)       references auth.users(id) on delete cascade,
                                   add foreign key (guest)      references auth.users(id) on delete cascade;
-- プレイ学習：1試合 = 1行（シャッフルの種と、選んだ手の並び。これだけで試合を再現できる）
create table public.horo_learn (
  user_id    uuid not null references auth.users(id) on delete cascade,
  id         text not null check (id ~ '^[a-z0-9]{6,40}$'),
  data       jsonb not null check (octet_length(data::text) < 100000),
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index horo_learn_created on public.horo_learn (created_at desc);

do $$ declare t text; begin
  foreach t in array array['horo_dist_decks','horo_changelog','horo_play_log','horo_rooms','horo_learn'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to service_role', t);
  end loop;
end $$;
-- メンバーは「配布中のデッキ」と「公開した更新履歴」だけを読める。ほかは関数だけを通す
grant select on public.horo_dist_decks, public.horo_changelog to authenticated;
create policy "horo dist: members read active" on public.horo_dist_decks for select to authenticated
  using (active and (select private.is_member()));
create policy "horo log: members read published" on public.horo_changelog for select to authenticated
  using (published and (select private.is_member()));

-- 2) 関数：ばぼるーむの定義から、名前だけ置きかえて作る
do $$ declare f record; d text; begin
  for f in select p.oid, n.nspname, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'public' and p.proname in ('dist_add','dist_all','dist_set','dist_del','log_add','log_all','log_set','log_del',
      'play_start','play_end','play_stats','play_recent','create_room','join_room','close_room'))
       or (n.nspname = 'private' and p.proname = 'room_member')
  loop
    d := pg_get_functiondef(f.oid);
    d := replace(d, 'FUNCTION ' || f.nspname || '.' || f.proname || '(', 'FUNCTION ' || f.nspname || '.horo_' || f.proname || '(');
    d := replace(d, 'public.dist_decks', 'public.horo_dist_decks');
    d := replace(d, 'public.changelog', 'public.horo_changelog');
    d := replace(d, 'public.play_log', 'public.horo_play_log');
    d := replace(d, ' rooms.code', ' horo_rooms.code');
    d := replace(d, 'public.rooms', 'public.horo_rooms');
    d := replace(d, 'babo-room:', 'horo-room:');
    execute d;
  end loop;
end $$;

-- 3) プレイ学習と、管理者用の「最後に保存した日時」
create function public.horo_learn_put(p_id text, p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  if jsonb_typeof(p_data) is distinct from 'object' then raise exception 'bad data'; end if;
  insert into public.horo_learn (user_id, id, data) values (auth.uid(), p_id, p_data)
  on conflict (user_id, id) do update set data = excluded.data;
  -- 1人500試合まで（古いものから消す）
  delete from public.horo_learn l where l.user_id = auth.uid() and l.id in
    (select x.id from public.horo_learn x where x.user_id = auth.uid() order by x.created_at desc offset 500);
end $$;
create function public.horo_learn_page(p_offset int, p_limit int) returns setof jsonb
language sql stable security definer set search_path = '' as $$
  select l.data || jsonb_build_object('id', l.id, 'by', coalesce(p.login_id, ''), 'byName', coalesce(p.display_name, ''), 'saved', l.created_at)
    from public.horo_learn l left join public.profiles p on p.user_id = l.user_id
   where private.is_admin() order by l.created_at desc, l.id
   offset greatest(p_offset, 0) limit least(greatest(p_limit, 1), 200);
$$;
create function public.horo_learn_purge() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.horo_learn where true;
end $$;
create function public.horo_save_times() returns table (user_id uuid, updated_at timestamptz, source text, bytes int)
language sql stable security definer set search_path = '' as $$
  select s.user_id, s.updated_at, 'app', s.bytes from public.horo_saves s where private.is_admin();
$$;

-- 4) 実行できるのはログインした人だけ
do $$ declare f record; begin
  for f in select p.oid::regprocedure sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public','private') and p.proname like 'horo\_%'
  loop
    execute format('revoke all on function %s from public, anon, service_role', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
end $$;

-- 5) Realtime：そのルームの2人だけが、そのチャンネルで送り・受け取りできる
create policy "horo rooms: members receive" on realtime.messages for select to authenticated
  using (realtime.messages.extension in ('broadcast', 'presence') and (select private.horo_room_member((select realtime.topic()))));
create policy "horo rooms: members send" on realtime.messages for insert to authenticated
  with check (realtime.messages.extension in ('broadcast', 'presence') and (select private.horo_room_member((select realtime.topic()))));
