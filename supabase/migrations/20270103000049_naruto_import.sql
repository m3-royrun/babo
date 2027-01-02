-- カードを足す入口（card-import・0046）を、ナルトカードでも使えるようにする。しくみと守りは同じ（30分・1回だけの合言葉。登録ずみのカードは変えない）
alter table private.card_tickets drop constraint card_tickets_game_check;
alter table private.card_tickets add constraint card_tickets_game_check check (game in ('app', 'horo', 'niji', 'naruto'));
do $$ declare d text := pg_get_functiondef('public.card_ticket_commit(text,bigint,jsonb)'::regprocedure); begin
  if position('(''horo'',''niji'')' in d) = 0 then raise exception 'not found'; end if;
  execute replace(d, '(''horo'',''niji'')', '(''horo'',''niji'',''naruto'')');
end $$;
