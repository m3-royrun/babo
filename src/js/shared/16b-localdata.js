/* ばぼるーむ — 16b-localdata.js
 * 端末データの引き継ぎ：デッキと対戦記録（管理者用アプリではプレイ学習の記録も）を
 * ファイルに書き出す／ファイルから読み込む。機種変更や、旧アプリからの引っ越しに使う。
 * データはサーバーを通らず、ファイルで直接受け渡す */

const LOCAL_V = 'babo-local-1';
const MAX_LOCAL = 60 * 1024 * 1024;
/* 読み込んだデッキの形と長さを確かめる（ファイルの中身はデータとして扱う） */
function normDeckIn(o) {
  if (!o || typeof o !== 'object') return null;
  const id = String(o.id || '').slice(0, 80);
  if (!id) return null;
  const cards = {};
  if (o.cards && typeof o.cards === 'object')
    for (const [k, v] of Object.entries(o.cards).slice(0, 200)) {
      const n = Math.trunc(+v);
      if (n > 0 && n <= 40) cards[String(k).slice(0, 80)] = n;
    }
  const d = { id, name: String(o.name || '無題').slice(0, 60), cards };
  if (o.key) d.key = String(o.key).slice(0, 80);
  if (Number.isFinite(+o.updated)) d.updated = +o.updated;
  if (Number.isFinite(+o.order)) d.order = +o.order;
  if (o.roles && typeof o.roles === 'object') {
    d.roles = {};
    for (const [k, v] of Object.entries(o.roles).slice(0, 200))
      if (Array.isArray(v)) d.roles[String(k).slice(0, 80)] = v.slice(0, 6).map(x => String(x).slice(0, 12));
  }
  return d;
}
function normRecIn(o) {
  const r = normRec(o);
  if (!r) return null;
  for (const k of ['deckName', 'opp', 'name', 'memo', 'env']) r[k] = r[k].slice(0, 200);
  r.id = r.id.slice(0, 80);
  r.date = r.date.slice(0, 10);
  r.deckId = r.deckId.slice(0, 80);
  return r;
}
function localDataDlg() {
  openDlg(
    `<h3>データの引き継ぎ</h3>
<p class="mute fs14">この端末のデッキと対戦記録${CFG.app === 'admin' ? '・プレイ学習の記録' : ''}を、ファイルに書き出したり読み込んだりできます。別の端末に移すときに使ってください。</p>
<div class="row"><button type="button" id="ldexp" class="pri">書き出す</button></div>
<label class="mute">読み込むファイルを選ぶ<input type="file" id="ldimp" accept=".json,application/json"></label>
<p id="ldmsg" class="mute"></p>
<div class="row"><button value="close">閉じる</button></div>`,
    () => {},
  );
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
  const decks = (Array.isArray(j.decks) ? j.decks : []).map(normDeckIn).filter(Boolean);
  const recs = (Array.isArray(j.recs) ? j.recs : []).map(normRecIn).filter(Boolean);
  const learn = CFG.app === 'admin' && Array.isArray(j.learn) ? j.learn : [];
  const games = CFG.app === 'admin' && Array.isArray(j.learnGames) ? j.learnGames : [];
  confirmDlg(
    `デッキ${decks.length}個・対戦記録${recs.length}件${learn.length ? `・プレイ学習${learn.length}手` : ''}を読み込みます。同じものはファイルの内容で上書きし、ほかはそのまま残します。よろしいですか？`,
    async () => {
      const di = new Map(DECKS.map((d, i) => [d.id, i]));
      for (const d of decks) di.has(d.id) ? (DECKS[di.get(d.id)] = d) : DECKS.push(d);
      saveDecks();
      const ri = new Map(RECS.map((r, i) => [r.id, i]));
      for (const r of recs) ri.has(r.id) ? (RECS[ri.get(r.id)] = r) : RECS.push(r);
      saveRecs();
      let ln = 0;
      if (typeof LDB !== 'undefined') {
        const ok = x => x && typeof x.id === 'string' && /^[\w\-+.~:@]{1,190}$/.test(x.id) && x.data && typeof x.data === 'object';
        for (const x of learn) if (ok(x)) (await LDB.doc('learn/' + x.id).set(x.data), ln++);
        for (const x of games) if (ok(x)) await LDB.doc('learnGames/' + x.id).set(x.data);
      }
      toast(`デッキ${decks.length}個・対戦記録${recs.length}件${ln ? `・プレイ学習${ln}手` : ''}を読み込みました`);
      rerender();
    },
  );
}
document.addEventListener('click', e => {
  if (e.target.id === 'ldopen') localDataDlg();
});
