create table private.card_tickets (hash text primary key check (hash ~ '^[0-9a-f]{64}$'), game text not null check (game in ('app','horo','niji')), expires_at timestamptz not null default now() + interval '30 minutes', used_at timestamptz);
alter table private.card_tickets enable row level security;
revoke all on private.card_tickets from public, anon, authenticated;
create function public.card_ticket_game(p_hash text) returns text language sql stable security definer set search_path to '' as $$ select game from private.card_tickets where hash = p_hash and used_at is null and expires_at > now() $$;
create function public.card_app_meta() returns jsonb language sql stable security definer set search_path to '' as $$ select jsonb_build_object('version', version, 'sha256', sha256) from public.master_meta where id = 1 $$;
create function public.card_ticket_commit(p_hash text, p_base bigint, p_cards jsonb) returns bigint language plpgsql security definer set search_path to '' as $$
declare g text; v bigint; d jsonb;
begin
  update private.card_tickets set used_at = now() where hash = p_hash and used_at is null and expires_at > now() and game in ('horo','niji') returning game into g;
  if g is null then raise exception 'ticket'; end if;
  if jsonb_typeof(p_cards) is distinct from 'object' or p_cards = '{}'::jsonb then raise exception 'bad data'; end if;
  execute format('select version, data from public.%I where id = 1 for update', g || '_master') into v, d;
  if v is distinct from p_base then raise exception 'conflict'; end if;
  if exists (select 1 from jsonb_object_keys(p_cards) k where d->'cards' ? k) then raise exception 'exists'; end if;
  if exists (select 1 from jsonb_each(p_cards) e where split_part(e.value->>'l', '|', 1) is distinct from e.key
     or not exists (select 1 from storage.objects o where o.bucket_id = 'master' and o.name = g || '/img/' || (e.value->>'img'))) then raise exception 'bad card or image'; end if;
  d := jsonb_set(d, '{cards}', (d->'cards') || p_cards);
  if octet_length(d::text) > 5242880 then raise exception 'too large'; end if;
  execute format('insert into public.%I (version, data) select version, data from public.%I where id = 1 on conflict (version) do nothing', g || '_master_history', g || '_master');
  execute format('delete from public.%I where version <= $1 - 20', g || '_master_history') using v;
  execute format('update public.%I set version = $1 + 1, data = $2, updated_at = now(), updated_by = null where id = 1', g || '_master') using v, d;
  return v + 1;
end $$;
create function public.card_ticket_commit_app(p_hash text, p_base bigint, p_count int, p_sha text) returns bigint language plpgsql security definer set search_path to '' as $$
declare v bigint;
begin
  update private.card_tickets set used_at = now() where hash = p_hash and used_at is null and expires_at > now() and game = 'app';
  if not found then raise exception 'ticket'; end if;
  if p_sha !~ '^[0-9a-f]{64}$' then raise exception 'bad sha'; end if;
  update public.master_meta set version = version + 1, card_count = p_count, sha256 = p_sha, updated_at = now(), updated_by = null where id = 1 and version = p_base returning version into v;
  if v is null then raise exception 'conflict'; end if;
  return v;
end $$;
revoke all on function public.card_ticket_game(text), public.card_app_meta(), public.card_ticket_commit(text, bigint, jsonb), public.card_ticket_commit_app(text, bigint, int, text) from public, anon, authenticated;
grant execute on function public.card_ticket_game(text), public.card_app_meta(), public.card_ticket_commit(text, bigint, jsonb), public.card_ticket_commit_app(text, bigint, int, text) to service_role;
