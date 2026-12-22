/* デッキを組むカードゲームの共通部分 — d-ui.js：バックアップの画面（共用の関数の置きかえ） */
/* 「設定」のバックアップ：自動でアカウントに保存されるので、状態を見る・いま保存する */
function backupDlg() {
  openDlg(`<h3>バックアップ</h3><p class="m0">デッキと対戦記録は、変えるたびにアカウントへ自動で保存されます。同じIDでログインすれば、PCでもスマホでも同じ内容です。</p><p class="mute m0" id="syst">${esc(SY.st)}</p><p class="mute m0">デッキ${DECKS.length}個・対戦記録${RECS.length}件</p><div class="row"><button type="button" class="pri" id="synow">いま保存する</button><button value="x">閉じる</button></div>`);
  $('#synow').onclick = sync;
}
function backupOffer() {}
