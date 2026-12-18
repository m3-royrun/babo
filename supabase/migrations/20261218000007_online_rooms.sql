-- オンライン対戦のルーム
-- 親が「ルームを作成」で6文字のルームIDを発行し、子が「ルームに参加」でIDを入れてつながる。
-- 対戦中のやりとりは Supabase Realtime の Broadcast（非公開チャンネル）で行い、データベースには残さない。
-- 表は直接さわらせず、下の関数（本人確認つき）だけを通す。

create table public.rooms (
  id         uuid primary key default gen_random_uuid(),  -- チャンネル名の秘密の部分（ルームIDとは別。推測できない）
  code       text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  host       uuid not null references auth.users(id) on delete cascade,
  guest      uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.rooms enable row level security;
-- ポリシーは作らない：API から直接は読めも書けもしない
revoke all on public.rooms from public, anon, authenticated;
grant select, insert, update, delete on public.rooms to service_role;

-- ルームを作る（前に自分が作ったルームと、古いルームは消す）。ルームIDとチャンネル名を返す
create or replace function public.create_room() returns table (code text, topic text)
language plpgsql security definer set search_path = '' as $$
declare
  abc constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  c text; r public.rooms; n int := 0;
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.rooms where host = auth.uid() or created_at < now() - interval '12 hours';
  loop
    c := '';
    for k in 1..6 loop
      c := c || substr(abc, 1 + floor(random() * length(abc))::int, 1);
    end loop;
    begin
      insert into public.rooms (code, host) values (c, auth.uid()) returning * into r;
      exit;
    exception when unique_violation then
      n := n + 1;
      if n > 20 then raise exception 'busy'; end if;
    end;
  end loop;
  return query select r.code, 'babo-room:' || r.id::text;
end $$;

-- ルームに参加する（作ってから30分以内・相手がまだいないルームだけ）。チャンネル名を返す
create or replace function public.join_room(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare c text; r public.rooms;
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  c := upper(btrim(coalesce(p_code, '')));
  if c !~ '^[A-HJ-NP-Z2-9]{6}$' then raise exception 'not found'; end if;
  select * into r from public.rooms
   where rooms.code = c and created_at > now() - interval '30 minutes'
   for update;
  if not found then raise exception 'not found'; end if;
  if r.host = auth.uid() then raise exception 'own room'; end if;
  if r.guest is not null and r.guest <> auth.uid() then raise exception 'full'; end if;
  update public.rooms set guest = auth.uid() where id = r.id;
  return 'babo-room:' || r.id::text;
end $$;

-- 対戦を終えたらルームを消す（親か子のどちらでも）
create or replace function public.close_room(p_topic text) returns void
language sql security definer set search_path = '' as $$
  delete from public.rooms r
   where 'babo-room:' || r.id::text = p_topic
     and (r.host = auth.uid() or r.guest = auth.uid());
$$;

revoke all on function public.create_room(), public.join_room(text), public.close_room(text) from public, anon;
grant execute on function public.create_room(), public.join_room(text), public.close_room(text) to authenticated;

-- Realtime：そのルームの親と子だけが、そのチャンネルに入って送り・受け取りできる
create or replace function private.room_member(p_topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_member() and exists (
    select 1 from public.rooms r
     where 'babo-room:' || r.id::text = p_topic
       and (r.host = (select auth.uid()) or r.guest = (select auth.uid())));
$$;
revoke all on function private.room_member(text) from public, anon;
grant execute on function private.room_member(text) to authenticated;

create policy "rooms: members receive" on realtime.messages for select to authenticated
  using (realtime.messages.extension in ('broadcast', 'presence') and (select private.room_member((select realtime.topic()))));
create policy "rooms: members send" on realtime.messages for insert to authenticated
  with check (realtime.messages.extension in ('broadcast', 'presence') and (select private.room_member((select realtime.topic()))));
