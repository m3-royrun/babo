/* ばぼるーむ — 16b-localdata.js
 * 端末データの引き継ぎ：デッキと対戦記録（管理者用アプリではプレイ学習の記録も）を
 * ファイルに書き出す／ファイルから読み込む（管理者用アプリだけ）。
 * あわせて、サーバーのバックアップ（16a-backup.js）へ保存すると、同じアカウントのユーザー用アプリに取り込める */

/* LOCAL_V・normDeckIn・normRecIn・mergeLocal は 16a-backup.js にある */
const MAX_LOCAL = 60 * 1024 * 1024;
function localDataDlg() {
  openDlg(
    `<h3>データの引き継ぎ</h3>
<p class="mute fs14">この端末のデッキと対戦記録・プレイ学習の記録を、ファイルに書き出したり読み込んだりできます。</p>
<div class="row"><button type="button" id="ldexp" class="pri">書き出す</button></div>
<label class="mute">読み込むファイルを選ぶ<input type="file" id="ldimp" accept=".json,application/json"></label>
<p id="ldmsg" class="mute"></p>
${backupBox()}
<div class="row mt6"><button value="close">閉じる</button></div>`,
    () => {},
  );
  backupBind();
  $('#ldexp').onclick = async () => {
    const o = { v: LOCAL_V, at: new Date().toISOString(), decks: DECKS, recs: RECS };
    if (CFG.app === 'admin' && typeof LDB !== 'undefined') {
      o.learn = (await LDB.collection('learn').get()).docs.map(d => ({ id: d.id, data: d.data() }));
      o.learnGames = (await LDB.collection('learnGames').get()).docs.map(d => ({ id: d.id, data: d.data() }));
    }
    const d = new Date();
    saveFile(`babo-data-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.json`, new Blob([JSON.stringify(o)], { type: 'application/json' }));
    $('#ldmsg').textContent = `デッキ${DECKS.length}個・対戦記録${RECS.length}件を書き出しました`;
  };
  $('#ldimp').onchange = e => localImport(e.target.files[0]);
}
async function localImport(f) {
  const m = $('#ldmsg');
  if (!f) return;
  if (f.size > MAX_LOCAL) return (m.textContent = 'ファイルが大きすぎます');
  let j;
  try {
    j = JSON.parse(await f.text());
    if (!j || j.v !== LOCAL_V) throw new Error();
  } catch (e) {
    return (m.textContent = '引き継ぎ用のファイルではありません');
  }
  const decks = Array.isArray(j.decks) ? j.decks : [];
  const recs = Array.isArray(j.recs) ? j.recs : [];
  const learn = CFG.app === 'admin' && Array.isArray(j.learn) ? j.learn : [];
  const games = CFG.app === 'admin' && Array.isArray(j.learnGames) ? j.learnGames : [];
  confirmDlg(
    `デッキ${decks.length}個・対戦記録${recs.length}件${learn.length ? `・プレイ学習${learn.length}手` : ''}を読み込みます。同じものはファイルの内容で上書きし、ほかはそのまま残します。よろしいですか？`,
    async () => {
      mergeLocal({ decks, recs });
      let ln = 0;
      if (typeof LDB !== 'undefined') {
        const ok = x => x && typeof x.id === 'string' && /^[\w\-+.~:@]{1,190}$/.test(x.id) && x.data && typeof x.data === 'object';
        for (const x of learn) if (ok(x)) (await LDB.doc('learn/' + x.id).set(x.data), ln++);
        for (const x of games) if (ok(x)) await LDB.doc('learnGames/' + x.id).set(x.data);
      }
      toast(`デッキ${decks.length}個・対戦記録${recs.length}件${ln ? `・プレイ学習${ln}手` : ''}を読み込みました`);
    },
  );
}
document.addEventListener('click', e => {
  if (e.target.closest('#ldopen')) localDataDlg();
});
