/* ほろるーむ・にじるーむの共通部分 — d-ui.js：名前と保存の画面（共用の関数の置きかえ） */
/* 上の「保存」ボタン：デッキと記録は自動でアカウントに保存されるので、状態を見る・いま保存する */
function renderWho() {
  const el = $('#who'); if (!el || !ME) return;
  el.innerHTML = `${CFG.env !== 'prod' ? '<span class="envtag">開発用</span>' : ''}<button type="button" id="rnopen" class="who-name" title="表示名を変える">${esc(ME.display_name || ME.login_id)}</button><button type="button" id="bkopen" class="${SY.ok ? '' : 'warn'}">保存</button><button type="button" id="logout">ログアウト</button>`;
  $('#logout').onclick = () => confirmDlg('ログアウトしますか？（デッキと対戦記録はアカウントに残ります）', async () => { await SB.signOut(); store.set(PROF_KEY, null); location.reload(); });
}
function backupDlg() {
  openDlg(`<h3>保存</h3><p class="m0">デッキと対戦記録は、変えるたびにアカウントへ自動で保存されます。同じIDでログインすれば、PCでもスマホでも同じ内容です。</p><p class="mute m0" id="syst">${esc(SY.st)}</p><p class="mute m0">デッキ${DECKS.length}個・対戦記録${RECS.length}件</p><div class="row"><button type="button" class="pri" id="synow">いま保存する</button><button value="x">閉じる</button></div>`);
  $('#synow').onclick = sync;
}
function backupOffer() {}
