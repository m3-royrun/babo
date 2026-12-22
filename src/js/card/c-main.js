/* ほろるーむ・にじるーむ・おとるーむの共通部分 — c-main.js：起動（ログインを確かめてから始める。00-auth.js の authCheck → startApp） */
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
if (!ADMIN && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
authCheck();
