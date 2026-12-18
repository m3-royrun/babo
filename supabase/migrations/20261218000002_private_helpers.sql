-- 判定用の関数を API から見えない private スキーマへ移す（RLS からは今までどおり使える）
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
alter function public.is_member() set schema private;
alter function public.is_admin()  set schema private;

create or replace function public.bump_master(p_count int, p_sha text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  if not private.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_sha !~ '^[0-9a-f]{64}$' then raise exception 'bad sha'; end if;
  update public.master_meta
     set version = version + 1, card_count = greatest(p_count,0), sha256 = p_sha,
         updated_at = now(), updated_by = auth.uid()
   where id = 1 returning version into v;
  return v;
end $$;
