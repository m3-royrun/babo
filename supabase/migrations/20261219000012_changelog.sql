-- 更新履歴：管理者が書き（自動の下書きも入る）、「ユーザーに公開」にしたものだけユーザーのアプリに出る
-- 配布デッキと同じく、書き込みは本人確認つきの関数だけ。ユーザーは公開中の行を読むだけ
create table public.changelog (
  id         uuid primary key default gen_random_uuid(),
  kind       text not null default 'info' check (kind in ('fix', 'card', 'deck', 'info')),
  title      text not null check (char_length(title) between 1 and 80),
  body       text not null default '' check (char_length(body) <= 2000),
  published  boolean not null default false,
  pub_at     timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null default auth.uid()
);
create index changelog_pub on public.changelog (pub_at desc) where published;
alter table public.changelog enable row level security;
create policy "log: members read published" on public.changelog for select to authenticated
  using (published and (select private.is_member()));
create policy "log: admin reads all" on public.changelog for select to authenticated
  using ((select private.is_admin()));
grant select on public.changelog to authenticated;
grant all on public.changelog to service_role;
revoke all on public.changelog from anon;
revoke insert, update, delete, truncate, references, trigger on public.changelog from authenticated;

-- 文字のそうじ：制御文字（改行・タブは残す）と < > を外す
create or replace function private.log_clean(s text, n int) returns text
language sql immutable set search_path = '' as $$
  select left(btrim(regexp_replace(coalesce(s, ''), '[\x01-\x08\x0b\x0c\x0e-\x1f\x7f<>]', '', 'g')), n);
$$;
revoke all on function private.log_clean(text, int) from public, anon, authenticated;

create or replace function public.log_add(p_kind text, p_title text, p_body text, p_published boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid; t text;
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  t := private.log_clean(p_title, 80);
  if char_length(t) < 1 then raise exception 'bad data'; end if;
  insert into public.changelog (kind, title, body, published, pub_at)
  values (case when p_kind in ('fix', 'card', 'deck', 'info') then p_kind else 'info' end,
          t, private.log_clean(p_body, 2000), coalesce(p_published, false),
          case when coalesce(p_published, false) then now() end)
  returning id into v;
  return v;
end $$;

create or replace function public.log_all() returns table (
  id uuid, kind text, title text, body text, published boolean, pub_at timestamptz, created_at timestamptz, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select l.id, l.kind, l.title, l.body, l.published, l.pub_at, l.created_at, l.updated_at
    from public.changelog l where private.is_admin() order by l.created_at desc limit 500;
$$;

-- 公開に切りかえたときだけ pub_at を今にする（ユーザーのアプリで新着になる）
create or replace function public.log_set(p_id uuid, p_kind text, p_title text, p_body text, p_published boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare t text;
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  t := private.log_clean(p_title, 80);
  if char_length(t) < 1 then raise exception 'bad data'; end if;
  update public.changelog set
    kind = case when p_kind in ('fix', 'card', 'deck', 'info') then p_kind else kind end,
    title = t,
    body = private.log_clean(p_body, 2000),
    pub_at = case when coalesce(p_published, false) and not published then now() else pub_at end,
    published = coalesce(p_published, false),
    updated_at = now()
  where id = p_id;
end $$;

create or replace function public.log_del(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.changelog where id = p_id;
end $$;

revoke all on function public.log_add(text, text, text, boolean), public.log_all(),
  public.log_set(uuid, text, text, text, boolean), public.log_del(uuid) from public, anon;
grant execute on function public.log_add(text, text, text, boolean), public.log_all(),
  public.log_set(uuid, text, text, text, boolean), public.log_del(uuid) to authenticated;
