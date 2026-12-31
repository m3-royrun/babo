-- おばけ横丁：途中の店の保存（1人1つ・上書き。本人の分だけ）
-- 表は直接さわらせず、下の関数だけを通す
create table public.obake_saves (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.obake_saves enable row level security;
revoke all on public.obake_saves from public, anon, authenticated;
grant select, insert, update, delete on public.obake_saves to service_role;

create function public.obake_save(p_data jsonb) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare t timestamptz;
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  if jsonb_typeof(p_data) is distinct from 'object' then raise exception 'bad data'; end if;
  if octet_length(p_data::text) > 32768 then raise exception 'too large'; end if;
  insert into public.obake_saves (user_id, data, updated_at) values (auth.uid(), p_data, now())
  on conflict (user_id) do update set data = excluded.data, updated_at = excluded.updated_at
  returning updated_at into t;
  return t;
end $$;
create function public.obake_load() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select s.data from public.obake_saves s where s.user_id = auth.uid());
end $$;
revoke all on function public.obake_save(jsonb), public.obake_load() from public, anon, service_role;
grant execute on function public.obake_save(jsonb), public.obake_load() to authenticated;
