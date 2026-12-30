/* バボカ — 16d-dist.js
 * 配布デッキを受け取る（ユーザー用アプリ）：管理者が配布したデッキが届くと、1つずつ「受け取る」「受け取らない」を選ぶ画面を出す。
 * 受け取ると「（配布）デッキ名」として自分のデッキに足す。選ぶのは1つのデッキにつき1回だけ（どちらを選んでも、もう届かない。選んだ印 distGot はアカウントにも残る）
 * 選ばなかったデッキは残り、デッキ画面の「配布デッキが届いています」か、次にアプリを開いた時に選べる */

const DIST_PREFIX = '（配布）';
let distWait = [], distT; // まだ選んでいないデッキ
const distAsked = new Set(); // アプリを開いてから、もう画面を出したデッキ（何度も出さない）
const distGot = () => new Set(store.get('vbsim.distGot', []));
async function receiveDist() {
  if (CFG.app === 'admin' || !SB.session || !navigator.onLine) return;
  /* アカウントの内容と合わせる前だと、ほかの端末でもう選んだデッキをまた聞いてしまう */
  if (typeof sync === 'function' && !syOnce) return;
  let rows;
  try {
    rows = await SB.select('dist_decks', 'select=id,name,data,created_at&active=is.true&order=created_at');
  } catch (e) {
    return;
  }
  const got = distGot(), wait = [];
  for (const r of rows || []) {
    if (!r || typeof r.id !== 'string' || got.has(r.id)) continue;
    const id = 'dist-' + r.id;
    if (DECKS.some(d => d.id === id)) continue;
    /* 配布データも人が書いたデータ：形と長さを確かめる（16a-backup.js の normDeckIn） */
    const d = normDeckIn({ ...(r.data || {}), id, name: DIST_PREFIX + String(r.name || '').slice(0, 40) });
    if (d && Object.keys(d.cards).length) wait.push({ id: r.id, at: r.created_at, d });
  }
  distWait = wait;
  distBar();
  clearInterval(distT);
  if (wait.some(x => !distAsked.has(x.id))) distT = setInterval(distPop, 1000);
}
/* 対戦中・ルームにいる間・デッキの編集中・入力中・ほかの画面を開いている間は、終わるまで待つ */
function distPop() {
  if (!distWait.some(x => !distAsked.has(x.id))) return clearInterval(distT);
  if (document.hidden || view === 'game' || (view === 'decks' && deckMode === 'edit') || G?.tut || Online.active() || document.querySelector('dialog[open]') || document.activeElement?.matches('input,textarea,select')) return;
  clearInterval(distT);
  distDlg();
}
function distDlg() {
  const L = distWait.slice();
  if (!L.length) return;
  for (const x of L) distAsked.add(x.id);
  openDlg(
    `<h3>配布デッキが届いています</h3><p class="m0 fs14">デッキごとに、受け取るかどうかを選んでください。</p>
${L.length > 1 ? '<div class="row wrapb"><button type="button" data-dall="1">全部受け取る</button><button type="button" data-dall="0">全部受け取らない</button></div>' : ''}
<div class="dwl">${L.map((x, i) => `<div class="dwi" role="radiogroup" aria-label="${esc(x.d.name)}"><div><b>${esc(x.d.name.slice(DIST_PREFIX.length) || '無題')}</b> <span class="mute fs13">${Object.values(x.d.cards).reduce((a, b) => a + b, 0)}枚・${esc(fmtDate(x.at, 'md'))}</span></div><div class="seg"><label><input type="radio" name="dw${i}" value="1" />受け取る</label><label><input type="radio" name="dw${i}" value="0" />受け取らない</label></div></div>`).join('')}</div>
<p class="mute m0 fs13">選んでいないデッキは、あとで「デッキ」の画面から選べます。「受け取らない」にしたデッキは、もう届きません。</p>
<div class="row"><button value="ok" class="pri" disabled>決定</button><button value="no">あとで決める</button></div>`,
    v => {
      if (v === 'ok') distTake(L.map((x, i) => [x, F.querySelector(`[name=dw${i}]:checked`)?.value]));
    },
  );
  const F = document.querySelector('.dwl').closest('form'), ok = F.querySelector('[value=ok]');
  const chk = () => (ok.disabled = !F.querySelector('.dwl input:checked'));
  F.querySelector('.dwl').onchange = chk;
  F.querySelectorAll('[data-dall]').forEach(b => (b.onclick = () => { F.querySelectorAll(`.dwl input[value="${b.dataset.dall}"]`).forEach(e => (e.checked = true)); chk(); }));
}
/* picks … [届いたデッキ, '1'（受け取る）・'0'（受け取らない）・なし（まだ選ばない）] */
function distTake(picks) {
  const got = distGot(), added = []; let no = 0;
  for (const [x, v] of picks) {
    if (v !== '1' && v !== '0') continue;
    if (!got.has(x.id)) {
      got.add(x.id);
      if (v === '0') no++;
      else if (!DECKS.some(d => d.id === x.d.id)) { const d = { ...x.d, updated: Date.now() }; DECKS.push(d); added.push(d); }
    }
    distWait = distWait.filter(y => y.id !== x.id);
  }
  store.set('vbsim.distGot', [...got]);
  if (added.length) { saveDecks(); noteNewDecks(added.map(d => d.id)); }
  else if (typeof saveSoon === 'function') saveSoon(); // 「受け取らない」も、ほかの端末に伝える
  rerender();
  distBar();
  if (added.length) toast(`デッキを受け取りました：${added.slice(0, 3).map(d => d.name).join('、')}${added.length > 3 ? ` ほか${added.length - 3}個` : ''}`);
  else if (no) toast('受け取らないにしました');
}
/* デッキ画面：まだ選んでいない配布デッキがある時だけ、一覧の上に出す */
function distBar() {
  let b = $('#dwait');
  if (!distWait.length) return void b?.remove();
  if (!b) {
    b = document.createElement('button');
    b.type = 'button';
    b.id = 'dwait';
    b.className = 'pri';
    b.onclick = distDlg;
    $('#dlist').before(b);
  }
  b.textContent = `配布デッキが届いています（${distWait.length}個）`;
}
