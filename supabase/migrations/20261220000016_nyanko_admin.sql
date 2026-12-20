-- ドロボーにゃんこの管理者用：ログ・コインの調整・ガチャの金額
-- どの表も直接はさわらせず、下の関数だけを通す（RLS はオン・ポリシーなし）
--   ・ログを書くのは本人の分だけ（nyanko_log_put）。読むのは管理者だけ
--   ・コインの調整は管理者が「渡す（引く）予定」を置き、本人のアプリが次に開いたときに受け取る（nyanko_claim）
--     （セーブデータは端末が正なので、サーバー側で直接書きかえない）
--   ・ガチャの金額はだれでも（メンバー）読めて、変えられるのは管理者だけ

-- ---------- ガチャの金額（1行だけ） ----------
create table public.nyanko_config (
  id         int primary key default 1 check (id = 1),
  cost_cat   int not null default 200 check (cost_cat between 1 and 1000000),
  cost_cos   int not null default 100 check (cost_cos between 1 and 1000000),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
insert into public.nyanko_config (id) values (1);
alter table public.nyanko_config enable row level security;
revoke all on public.nyanko_config from public, anon, authenticated;
grant all on public.nyanko_config to service_role;

-- ---------- ログ ----------
create table public.nyanko_log (
  id      bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind    text not null check (kind in ('stage', 'gacha', 'grant', 'claim', 'config')),
  stage   int,
  ok      boolean,
  coins   int,
  note    text check (char_length(note) <= 120),
  at      timestamptz not null default now()
);
create index nyanko_log_at on public.nyanko_log (at desc);
create index nyanko_log_user_at on public.nyanko_log (user_id, at desc);
alter table public.nyanko_log enable row level security;
revoke all on public.nyanko_log from public, anon, authenticated;
grant all on public.nyanko_log to service_role;

-- ---------- コインの調整（受け取り待ち） ----------
create table public.nyanko_grants (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  amount     int not null check (amount <> 0 and amount between -10000000 and 10000000),
  note       text not null default '' check (char_length(note) <= 60),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  claimed_at timestamptz
);
create index nyanko_grants_pending on public.nyanko_grants (user_id) where claimed_at is null;
alter table public.nyanko_grants enable row level security;
revoke all on public.nyanko_grants from public, anon, authenticated;
grant all on public.nyanko_grants to service_role;

-- 文字のそうじ（制御文字と < > を消して長さを切る）
create or replace function private.nyanko_txt(p text, n int) returns text
language sql immutable set search_path = '' as $$
  select left(btrim(regexp_replace(coalesce(p, ''), '[\x00-\x1f\x7f<>]', '', 'g')), n);
$$;

-- ---------- メンバー（ゲーム）が使う ----------
create or replace function public.nyanko_config_get() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('cat', c.cost_cat, 'cos', c.cost_cos)
    from public.nyanko_config c where c.id = 1 and private.is_member();
$$;

-- ログを書く：1人1日2000件まで（いたずら防止）
create or replace function public.nyanko_log_put(p_kind text, p_stage int, p_ok boolean, p_coins int, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_kind not in ('stage', 'gacha') then raise exception 'bad data'; end if;
  if (select count(*) from public.nyanko_log
       where user_id = auth.uid() and at > now() - interval '1 day') >= 2000 then
    raise exception 'log limit reached' using errcode = '54000';
  end if;
  insert into public.nyanko_log (user_id, kind, stage, ok, coins, note)
  values (auth.uid(), p_kind,
          case when p_stage between 1 and 1000 then p_stage end,
          p_ok,
          greatest(-100000000, least(100000000, coalesce(p_coins, 0))),
          private.nyanko_txt(p_note, 120));
end $$;

-- 受け取り待ちのコインを受け取る（受け取ったものは印をつけて、2回は受け取れない）
create or replace function public.nyanko_claim() returns table (amount int, note text)
language plpgsql security definer set search_path = '' as $$
declare t int;
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  return query
    update public.nyanko_grants g set claimed_at = now()
     where g.user_id = auth.uid() and g.claimed_at is null
    returning g.amount, g.note;
  get diagnostics t = row_count;
  if t > 0 then
    insert into public.nyanko_log (user_id, kind, coins, note)
    select auth.uid(), 'claim', coalesce(sum(g.amount), 0)::int, t || '件を受け取り'
      from public.nyanko_grants g
     where g.user_id = auth.uid() and g.claimed_at = now();
  end if;
end $$;

-- ---------- 管理者だけ ----------
-- ユーザー一覧（最後にクラウドへ保存されたときのコイン・ステージなど）
create or replace function public.nyanko_admin_users() returns table (
  user_id uuid, login_id text, display_name text, disabled boolean,
  coins bigint, best int, xp bigint, nick text, saved_at timestamptz, pending bigint, last_play timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.user_id, coalesce(p.login_id, ''), coalesce(p.display_name, ''), coalesce(p.disabled, false),
         case when jsonb_typeof(s.data->'coins') = 'number' then (s.data->>'coins')::numeric::bigint end,
         case when jsonb_typeof(s.data->'best') = 'number' then (s.data->>'best')::numeric::int end,
         case when jsonb_typeof(s.data->'xp') = 'number' then (s.data->>'xp')::numeric::bigint end,
         left(coalesce(s.data->>'name', ''), 20),
         s.updated_at,
         (select coalesce(sum(g.amount), 0) from public.nyanko_grants g where g.user_id = p.user_id and g.claimed_at is null),
         (select max(l.at) from public.nyanko_log l where l.user_id = p.user_id and l.kind in ('stage', 'gacha'))
    from public.profiles p
    left join public.nyanko_saves s on s.user_id = p.user_id
   where private.is_admin()
   order by s.updated_at desc nulls last, p.login_id;
$$;

-- ログ（新しい順。p_user を入れるとその人だけ。p_kind を入れるとその種類だけ）
create or replace function public.nyanko_log_recent(p_limit int, p_user uuid, p_kind text) returns table (
  id bigint, login_id text, display_name text, kind text, stage int, ok boolean, coins int, note text, at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.id, coalesce(p.login_id, ''), coalesce(p.display_name, ''), l.kind, l.stage, l.ok, l.coins, l.note, l.at
    from public.nyanko_log l left join public.profiles p on p.user_id = l.user_id
   where private.is_admin()
     and (p_user is null or l.user_id = p_user)
     and (coalesce(p_kind, '') = '' or l.kind = p_kind)
   order by l.at desc, l.id desc
   limit least(greatest(coalesce(p_limit, 100), 1), 500);
$$;

-- 人ごとのまとめ（p_days 日以内。0 なら全部）
create or replace function public.nyanko_stats(p_days int) returns table (
  login_id text, display_name text, plays bigint, clears bigint, best_stage int, earned bigint, pulls bigint, spent bigint, last_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select coalesce(p.login_id, ''), coalesce(p.display_name, ''),
         count(*) filter (where l.kind = 'stage'),
         count(*) filter (where l.kind = 'stage' and l.ok),
         max(l.stage) filter (where l.kind = 'stage' and l.ok),
         coalesce(sum(l.coins) filter (where l.kind = 'stage'), 0),
         count(*) filter (where l.kind = 'gacha'),
         coalesce(-sum(l.coins) filter (where l.kind = 'gacha'), 0),
         max(l.at)
    from public.nyanko_log l left join public.profiles p on p.user_id = l.user_id
   where private.is_admin() and l.kind in ('stage', 'gacha')
     and (coalesce(p_days, 0) <= 0 or l.at > now() - make_interval(days => least(p_days, 3650)))
   group by 1, 2
   order by max(l.at) desc;
$$;

-- コインを渡す（マイナスなら引く）。本人のアプリが次に開いたときに反映される
create or replace function public.nyanko_grant(p_user uuid, p_amount int, p_note text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint; n text;
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_amount is null or p_amount = 0 or p_amount not between -10000000 and 10000000 then raise exception 'bad amount'; end if;
  if not exists (select 1 from public.profiles where user_id = p_user) then raise exception 'no such user'; end if;
  n := private.nyanko_txt(p_note, 60);
  insert into public.nyanko_grants (user_id, amount, note, created_by)
  values (p_user, p_amount, n, auth.uid()) returning id into v;
  insert into public.nyanko_log (user_id, kind, coins, note)
  values (p_user, 'grant', p_amount, left('管理者が調整' || case when n <> '' then '：' || n else '' end, 120));
  return v;
end $$;

-- まだ受け取られていない調整を取り消す
create or replace function public.nyanko_grant_cancel(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid; a int;
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.nyanko_grants where id = p_id and claimed_at is null returning user_id, amount into u, a;
  if u is not null then
    insert into public.nyanko_log (user_id, kind, coins, note) values (u, 'grant', -a, '調整を取り消し');
  end if;
end $$;

-- 調整の一覧（新しい順）
create or replace function public.nyanko_grants_recent(p_limit int) returns table (
  id bigint, login_id text, display_name text, amount int, note text, created_at timestamptz, claimed_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select g.id, coalesce(p.login_id, ''), coalesce(p.display_name, ''), g.amount, g.note, g.created_at, g.claimed_at
    from public.nyanko_grants g left join public.profiles p on p.user_id = g.user_id
   where private.is_admin()
   order by g.created_at desc
   limit least(greatest(coalesce(p_limit, 50), 1), 200);
$$;

-- ガチャの金額を変える
create or replace function public.nyanko_config_set(p_cat int, p_cos int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare o record;
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_cat is null or p_cos is null or p_cat not between 1 and 1000000 or p_cos not between 1 and 1000000 then
    raise exception 'bad cost';
  end if;
  select cost_cat, cost_cos into o from public.nyanko_config where id = 1;
  update public.nyanko_config set cost_cat = p_cat, cost_cos = p_cos, updated_at = now(), updated_by = auth.uid() where id = 1;
  insert into public.nyanko_log (user_id, kind, note)
  values (auth.uid(), 'config', format('ガチャの金額：猫 %s→%s・衣装 %s→%s', o.cost_cat, p_cat, o.cost_cos, p_cos));
  return jsonb_build_object('cat', p_cat, 'cos', p_cos);
end $$;

revoke all on function
  private.nyanko_txt(text, int),
  public.nyanko_config_get(), public.nyanko_log_put(text, int, boolean, int, text), public.nyanko_claim(),
  public.nyanko_admin_users(), public.nyanko_log_recent(int, uuid, text), public.nyanko_stats(int),
  public.nyanko_grant(uuid, int, text), public.nyanko_grant_cancel(bigint), public.nyanko_grants_recent(int),
  public.nyanko_config_set(int, int)
  from public, anon, service_role;
grant execute on function
  public.nyanko_config_get(), public.nyanko_log_put(text, int, boolean, int, text), public.nyanko_claim(),
  public.nyanko_admin_users(), public.nyanko_log_recent(int, uuid, text), public.nyanko_stats(int),
  public.nyanko_grant(uuid, int, text), public.nyanko_grant_cancel(bigint), public.nyanko_grants_recent(int),
  public.nyanko_config_set(int, int)
  to authenticated;
