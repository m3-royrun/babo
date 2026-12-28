/* バボカ!!BREAK 対戦シミュレーター — 17-main.js
 * 起動：ログインを確かめてから、最初の画面を出し、端末の画像とマスタを読み込む
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

function startApp() {
  const auto = typeof sync === 'function'; /* ユーザー用：デッキと記録をアカウントに自動で保存（16q-sync.js） */
  if (auto) ownerCheck();
  renderSetup();
  /* 管理者用アプリは「管理者用」の画面から始める */
  if (CFG.app === 'admin') show('cards');
  idbOpen()
    .then(loadImgs)
    .then(() => {
      applyBack();
      if (Object.keys(IMG).length) {
        rerender();
        if (view === 'game') renderGame();
      }
      return initMaster();
    });
  if (auto) {
    let last = Date.now();
    const fresh = async () => { await sync(); receiveDist(); };
    fresh();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - last > 5000) { last = Date.now(); fresh(); } });
    addEventListener('online', fresh);
  }
  /* とちゅうのオンライン対戦があれば戻る（16c-online.js） */
  Online.resume();
}
/* PWA：オフラインでも開けるように、アプリ本体をキャッシュする */
if (CFG.app !== 'admin') keepFresh(() => !['game', 'decks'].includes(view) && !(typeof Online !== 'undefined' && Online.active()));
authCheck();
