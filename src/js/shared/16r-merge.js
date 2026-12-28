/* デッキを組むゲーム（ばぼ・ほろ・にじ）で共用 — 16r-merge.js：アカウントに保存する中身と、端末どうしの合わせ方（送るのは 16q-sync.js）
 * デッキ・対戦記録・持っている枚数・並び順・消した印・受け取った配布デッキ */
const canSync = () => true;
let DEAD = store.get('dead', {}); // 消したデッキ・記録 { id: 消した時刻 }。ほかの端末で戻ってこないように
const markDead = id => { DEAD[id] = Date.now(); store.set('dead', DEAD); saveSoon(); };
const convDead = d => Object.fromEntries(Object.entries(d && typeof d === 'object' ? d : {}).slice(0, 5000).map(([k, v]) => [k.slice(0, 80), +v > 1 ? +v : Date.now()]));
/* ---- アカウントへの保存（○○_saves。ばぼるーむは backups）。2台の内容は id ごとに新しいほうを残して合わせる ---- */
let RECAT = store.get('recAt', {}), ORD = store.get('ord', { at: 0, m: {} });
function noteOrder() { const m = Object.fromEntries(DECKS.filter(d => d.order != null).map(d => [d.id, d.order])); if (canon(m) !== canon(ORD.m)) { ORD = { at: Date.now(), m }; store.set('ord', ORD); } }
/* 共用の 06-records.js から呼ばれる（登録・編集／削除） */
function recPut(r) { RECAT[r.id] = Date.now(); store.set('recAt', RECAT); saveSoon(); }
function recDel(id) { markDead(id); }
const packAll = () => ({ v: CFG.game ? 2 : LOCAL_V, decks: DECKS, recs: RECS, dead: DEAD, recAt: RECAT, ord: ORD, got: store.get('distGot', []), ...(typeof Own === 'undefined' ? {} : { own: Own.pack() }) });
/* ばぼるーむで自動保存がはじまった時の1回だけ：配布デッキは、どの端末でも同じ id なので、端末ごとに別々に直していたら、負けるほうも写しで残す */
function twin(d, dm) {
  const m = dm.get(d.id); if (!m || !d.id.startsWith('dist-') || canon(m.cards) === canon(d.cards)) return;
  const o = (d.updated || 0) > (m.updated || 0) ? m : d, id = `${d.id.slice(0, 60)}-${o.updated || 0}`;
  if (!dm.has(id)) dm.set(id, { ...structuredClone(o), id, name: `（別の端末）${o.name}`.slice(0, 60), order: undefined });
}
function mergeIn(j) { // サーバーの内容をこの端末に合わせる。サーバーのものもデータとして形を確かめる
  if (!j || typeof j !== 'object') return;
  for (const [k, v] of Object.entries(convDead(j.dead))) DEAD[k] = Math.max(DEAD[k] || 0, v);
  const dm = new Map(DECKS.map(d => [d.id, d])), first = !CFG.game && !!j.dead && !store.get('syInit', 0);
  for (const o of (Array.isArray(j.decks) ? j.decks : []).slice(0, 2000)) { const d = normDeckIn(typeof convDeck === 'function' ? convDeck(o) : o); if (first && d) twin(d, dm); if (d && (!dm.has(d.id) || (d.updated || 0) > (dm.get(d.id).updated || 0))) dm.set(d.id, d); }
  DECKS = [...dm.values()].filter(d => !DEAD[d.id] || (d.updated || 0) > DEAD[d.id]);
  if (j.ord && +j.ord.at > ORD.at && j.ord.m && typeof j.ord.m === 'object') { ORD = { at: +j.ord.at, m: j.ord.m }; for (const d of DECKS) if (Number.isFinite(+ORD.m[d.id])) d.order = +ORD.m[d.id]; }
  const rm = new Map(RECS.map(r => [r.id, r])), ra = j.recAt && typeof j.recAt === 'object' ? j.recAt : {};
  for (const o of (Array.isArray(j.recs) ? j.recs : []).slice(0, 50000)) { const r = normRecIn(typeof convRec === 'function' ? convRec(o) : o); if (r && (!rm.has(r.id) || (+ra[r.id] || 0) > (RECAT[r.id] || 0))) { rm.set(r.id, r); if (+ra[r.id]) RECAT[r.id] = +ra[r.id]; } }
  RECS = [...rm.values()].filter(r => !DEAD[r.id]);
  if (typeof Own !== 'undefined') Own.merge(j.own);
  store.set('distGot', [...new Set([...store.get('distGot', []), ...strs(j.got, 2000)])]);
  keepLocal();
}
function keepLocal() { store.set('decks', DECKS); store.set('vbsim.recs', RECS); store.set('dead', DEAD); store.set('recAt', RECAT); store.set('ord', ORD); }
/* 1台を2人で使うとき：ログインした人が変わったら、前の人の分をしまって入れかえる */
function ownerCheck() {
  const uid = SB.session?.uid, was = store.get('owner', null); if (!uid) return;
  const old = store.get('data:' + uid, null); // v1.1 までの保存
  if (was && was !== uid) {
    store.set('keep:' + was, packAll()); const k = store.get('keep:' + uid, null);
    DECKS = []; RECS = []; deckGone.clear(); DEAD = {}; RECAT = {}; ORD = { at: 0, m: {} }; store.set('distGot', []); store.set('syInit', null); if (typeof Own !== 'undefined') Own.reset(); if (k) mergeIn(k); keepLocal();
  }
  if (old) { mergeIn(old); store.set('data:' + uid, null); }
  store.set('owner', uid);
}
/* 「設定」のバックアップ：自動でアカウントに保存されるので、状態を見る・いま保存する */
function syncDlg() {
  openDlg(`<h3>バックアップ</h3><p class="m0">デッキ・対戦記録・持っている枚数は、変えるたびにアカウントへ自動で保存されます。同じIDでログインすれば、PCでもスマホでも同じ内容です。</p><p class="mute m0" id="syst">${esc(SY.st)}</p><p class="mute m0">デッキ${DECKS.length}個・対戦記録${RECS.length}件</p><div class="row"><button type="button" class="pri" id="synow">いま保存する</button><button value="x">閉じる</button></div>`);
  $('#synow').onclick = sync;
}
