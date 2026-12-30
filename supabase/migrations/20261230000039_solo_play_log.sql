-- 氷点・六刻の魔宴のプレイのログ（だれが・いつ・どのモードで・結果だけ。中身は残さない）と、氷点の成績の一覧（管理者用ホーム）
-- 表と関数はホロビートの horo_play_log・horo_play_* から写す（書くのは本人の分だけ・読むのは管理者だけ）。アプリより先に当てる
--   氷点のモード … climb 山に登る／trek 縦走／daily 今日の山。結果は win（登頂）・lose
--   六刻の魔宴のモード … cpu／hot（自分 vs 自分）／duo（1台で2人対戦）
set local check_function_bodies = off;
do $$ declare g text; m text; f text; d text; n text; begin
  foreach g in array array['hyoten', 'rokkoku'] loop
    m := case g when 'hyoten' then '(''climb'', ''trek'', ''daily'')' else '(''cpu'', ''hot'', ''duo'')' end;
    execute format('create table public.%I (like public.horo_play_log including all)', g || '_play_log');
    execute format('alter table public.%I drop constraint play_log_mode_check, add constraint play_log_mode_check check (mode in %s)', g || '_play_log', m);
    execute format('alter table public.%I add foreign key (user_id) references auth.users(id) on delete cascade', g || '_play_log');
    execute format('alter table public.%I enable row level security', g || '_play_log');
    execute format('revoke all on public.%I from public, anon, authenticated', g || '_play_log');
    execute format('grant select, insert, update, delete on public.%I to service_role', g || '_play_log');
    foreach f in array array['play_start(text)', 'play_end(uuid,text)', 'play_stats(int)', 'play_recent(int)'] loop
      d := replace(pg_get_functiondef(('public.horo_' || f)::regprocedure), 'horo_', g || '_');
      if f like 'play_start%' then
        n := replace(d, '(''cpu'', ''hot'', ''endless'', ''duo'', ''online'')', m);
        if n = d then raise exception 'play_start を書きかえられません'; end if;
        d := n;
      end if;
      execute d;
      execute format('revoke all on function public.%s from public, anon, service_role', g || '_' || f);
      execute format('grant execute on function public.%s to authenticated', g || '_' || f);
    end loop;
  end loop;
end $$;

-- 管理者：氷点の成績（みんなの記録。hyoten_saves の中身）
create function public.hyoten_records() returns table (login_id text, display_name text, data jsonb, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select coalesce(p.login_id, ''), coalesce(p.display_name, ''), s.data, s.updated_at
    from public.hyoten_saves s left join public.profiles p on p.user_id = s.user_id
   where private.is_admin()
   order by s.updated_at desc
   limit 1000;
$$;
revoke all on function public.hyoten_records() from public, anon, service_role;
grant execute on function public.hyoten_records() to authenticated;
