-- 本番用にだけ当ててあった変更を、リポジトリにも残す（開発用・本番用のずれをなくす）
-- 本番用には、ダッシュボードの「新しい表は自動で RLS を有効にする」設定で
-- public.rls_auto_enable()（イベントトリガー ensure_rls）が作られている。
-- その関数をアプリのロールから呼べないようにする。関数が無い環境（開発用）では何もしない。
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from anon, authenticated, public;
  end if;
end $$;
