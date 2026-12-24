/* カードゲームの共通部分 — c-main.js：起動（ログインを確かめてから始める。00-auth.js の authCheck → startApp） */
buildDB();
function startApp() {
  ownerCheck();
  if (ADMIN) show('cards'); else { show('play'); if (store.get('masterIds', null) === null && DB.length) store.set('masterIds', DB.map(c => c.id)); }
  updBadges();
  const fresh = async () => { await initMaster(); await sync(); if (typeof receiveDist === 'function') receiveDist(); loadLogs(); if (typeof learnFlush === 'function') learnFlush(); };
  fresh();
  let last = Date.now();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - last > 5000) { last = Date.now(); fresh(); } });
  addEventListener('online', fresh);
}
/* 新しいアプリが届いたら、対戦・デッキ編集・入力のじゃまにならない時に開き直す（古い本体のまま新しいカードの情報だけ届いて、効果が動かなくなるのを防ぐ） */
if (!ADMIN && 'serviceWorker' in navigator) {
  const SW = navigator.serviceWorker, had = !!SW.controller; let reg = null, t = 0;
  const free = () => !['game', 'decks'].includes(view) && !$('#dlg').open && !document.activeElement?.matches('input,textarea,select') && !(typeof Online !== 'undefined' && Online.active());
  SW.register('./sw.js', { scope: './' }).then(r => (reg = r)).catch(() => {});
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg?.update().catch(() => {}); });
  SW.addEventListener('controllerchange', () => { if (had && !t) t = setInterval(() => { if (free()) { clearInterval(t); location.reload(); } }, 1500); });
}
authCheck();
