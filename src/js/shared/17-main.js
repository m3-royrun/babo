/* バボカ!!BREAK 対戦シミュレーター — 17-main.js
 * 起動：ログインを確かめてから、最初の画面を出し、端末の画像とマスタを読み込む
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

function startApp() {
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
  /* とちゅうのオンライン対戦があれば戻る（16c-online.js） */
  Online.resume();
}
/* PWA：オフラインでも開けるように、アプリ本体をキャッシュする */
if (CFG.app !== 'admin' && 'serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
}
authCheck();
