/* おとるーむ — main.js：起動（ログインを確かめてから始める。00-auth.js の authCheck → startApp） */
buildDB();
function startApp() {
  ownerCheck(); if (ADMIN) show('cards'); else show('play'); updBadges();
  const fresh = async () => { await initMaster(); await sync(); loadLogs(); };
  fresh(); let last = Date.now();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - last > 5000) { last = Date.now(); fresh(); } });
  addEventListener('online', fresh);
}
if (!ADMIN && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
authCheck();
