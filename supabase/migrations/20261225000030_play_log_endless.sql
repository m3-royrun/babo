-- 対戦のログに「エンドレス」（勝ち抜きバトルの、負けるまで続くモード）を足す。全部のゲームの play_log と play_start
-- これまでの記録は「自分 vs CPU」（cpu）のまま。アプリより先に当てる
do $$ declare t text; d text; n text; begin
  foreach t in array array['', 'horo_', 'niji_', 'marvel_', 'autorica_'] loop
    execute format('alter table public.%I drop constraint play_log_mode_check', t || 'play_log');
    execute format('alter table public.%I add constraint play_log_mode_check check (mode in (''cpu'', ''hot'', ''endless'', ''duo'', ''online''))', t || 'play_log');
    d := pg_get_functiondef(format('public.%I(text)', t || 'play_start')::regprocedure);
    n := replace(d, '(''cpu'', ''hot'', ''duo'', ''online'')', '(''cpu'', ''hot'', ''endless'', ''duo'', ''online'')');
    if n = d then raise exception '% を書きかえられません', t || 'play_start'; end if;
    execute n;
  end loop;
end $$;
