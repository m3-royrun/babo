/* バボカ!!BREAK 対戦シミュレーター — 17-main.js
 * 起動：ログインを確かめてから、最初の画面を出し、端末の画像とマスタを読み込む
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

function startApp() {
  renderSetup();
  idbOpen()
    .then(loadImgs)
    .then(() => {
      if (Object.keys(IMG).length) {
        rerender();
        if (view === 'game') renderGame();
      }
      return initMaster();
    });
}
/* PWA：オフラインでも開けるように、アプリ本体をキャッシュする */
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
}
authCheck();
