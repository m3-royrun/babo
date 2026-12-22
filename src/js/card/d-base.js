/* カードを集めてデッキを組むゲーム（ほろるーむ・にじるーむ）の共通部分 — d-base.js：カードの一覧・デッキ・アカウントへの保存
 * 名前のつけかた：c- … ほろるーむ・にじるーむ・おとるーむの3つ、d- … ほろるーむ・にじるーむの2つで使う。ゲームごとの部分は src/horo/js/ などの同じ名前のファイル */
let MA = store.get('master', null) || { version: 0, cards: {}, decks: [] };
let DR = (ADMIN && store.get('draft', null)) || { cards: {} };
let ENT = {}, DB = [], BY = {}, PRESETS = [];
let G = null; // いまの対戦（共用ファイルが見る形）：{ mode, over: { winner } | null, online: { role, me, ended } | null }
const card = id => BY[id];
const okPreset = d => d && typeof d.id === 'string' && typeof d.n === 'string' && d.cards && typeof d.cards === 'object' && Object.entries(d.cards).every(([i, n]) => idOk(i) && Number.isInteger(n) && n > 0 && n <= 4);

const imgWant = () => Object.entries(ENT).filter(([, e]) => okImgName(e.img)).map(([id, e]) => [id, e.img]); // 使う画像 [カード番号, 画像の名前]
const canSync = () => true;
function showImg(id, key, blob) { // 対戦中の盤面には、その場で絵を入れる。ほかの画面はまとめて描き直す
  if (imgOf[id] === key && IMG[id]) return;
  if (IMG[id]) URL.revokeObjectURL(IMG[id]);
  IMG[id] = URL.createObjectURL(blob); imgOf[id] = key;
  document.querySelectorAll(`.cd[data-cid="${CSS.escape(id)}"]`).forEach(c => { c.querySelector('img')?.remove(); c.classList.add('im'); const i = new Image(); i.alt = ''; i.src = IMG[id]; c.prepend(i); });
  if (!imgT) imgT = setTimeout(() => { imgT = 0; calm(); }, 900);
}
/* ---- デッキ（端末に保存し、アカウントにも自動で保存する） ---- */
const loadDecks = () => (store.get('decks', null) || []).filter(d => d && d.id && d.cards);
let DECKS = loadDecks();
const deckGone = new Set();
let DEAD = store.get('dead', {}); // 消したデッキ・記録 { id: 消した時刻 }。ほかの端末で戻ってこないように
const saveDecks = () => { store.set('decks', DECKS); noteOrder(); saveSoon(); };
const markDead = id => { DEAD[id] = Date.now(); store.set('dead', DEAD); saveSoon(); };
/* はじめのデッキ（スタートデッキなど）：ふつうの自分のデッキとして1回だけ入る。編集も削除もできる */
function addStarters() {
  let n = 0;
  for (const p of PRESETS) if (!DEAD[p.id] && !DECKS.some(d => d.id === p.id)) { DECKS.push({ id: p.id, name: p.n.slice(0, 60), cards: { ...p.cards }, updated: 0, order: 1e6 + n }); n++; }
  if (n) { saveDecks(); calm(); }
}

/* ---- 前の版（v1.1 まで）のデッキと記録の形を、いまの形にする ---- */
function convDeck(o) { return o && typeof o === 'object' && o.name === undefined && o.n !== undefined ? { id: o.id, name: o.n, cards: o.cards, updated: o.at } : o; }
function convRec(o) {
  if (!o || typeof o !== 'object' || o.w === undefined) return o;
  const d = new Date(+o.t || 0);
  return { id: o.id, t: +o.t || 0, date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, deckId: '', deckName: o.a || '', opp: o.b || '', first: !!o.f, win: !!o.w, name: { cpu: 'CPU', hot: '一人二役', duo: '2人対戦' }[o.m] || '', memo: o.memo || '', env: '' };
}
const convDead = d => Object.fromEntries(Object.entries(d && typeof d === 'object' ? d : {}).slice(0, 5000).map(([k, v]) => [k.slice(0, 80), +v > 1 ? +v : Date.now()]));

/* ---- アカウントへの保存（○○_saves）。2台の内容は id ごとに新しいほうを残して合わせる ---- */
let RECAT = store.get('recAt', {}), ORD = store.get('ord', { at: 0, m: {} });
function noteOrder() { const m = Object.fromEntries(DECKS.filter(d => d.order != null).map(d => [d.id, d.order])); if (canon(m) !== canon(ORD.m)) { ORD = { at: Date.now(), m }; store.set('ord', ORD); } }
/* 共用の 06-records.js から呼ばれる（登録・編集／削除） */
function recPut(r) { RECAT[r.id] = Date.now(); store.set('recAt', RECAT); saveSoon(); }
function recDel(id) { markDead(id); }
const packAll = () => ({ v: 2, decks: DECKS, recs: RECS, dead: DEAD, recAt: RECAT, ord: ORD, got: store.get('distGot', []) });
function mergeIn(j) { // サーバーの内容をこの端末に合わせる。サーバーのものもデータとして形を確かめる
  if (!j || typeof j !== 'object') return;
  for (const [k, v] of Object.entries(convDead(j.dead))) DEAD[k] = Math.max(DEAD[k] || 0, v);
  const dm = new Map(DECKS.map(d => [d.id, d]));
  for (const o of (Array.isArray(j.decks) ? j.decks : []).slice(0, 2000)) { const d = normDeckIn(convDeck(o)); if (d && (!dm.has(d.id) || (d.updated || 0) > (dm.get(d.id).updated || 0))) dm.set(d.id, d); }
  DECKS = [...dm.values()].filter(d => !DEAD[d.id] || (d.updated || 0) > DEAD[d.id]);
  if (j.ord && +j.ord.at > ORD.at && j.ord.m && typeof j.ord.m === 'object') { ORD = { at: +j.ord.at, m: j.ord.m }; for (const d of DECKS) if (Number.isFinite(+ORD.m[d.id])) d.order = +ORD.m[d.id]; }
  const rm = new Map(RECS.map(r => [r.id, r])), ra = j.recAt && typeof j.recAt === 'object' ? j.recAt : {};
  for (const o of (Array.isArray(j.recs) ? j.recs : []).slice(0, 50000)) { const r = normRecIn(convRec(o)); if (r && (!rm.has(r.id) || (+ra[r.id] || 0) > (RECAT[r.id] || 0))) { rm.set(r.id, r); if (+ra[r.id]) RECAT[r.id] = +ra[r.id]; } }
  RECS = [...rm.values()].filter(r => !DEAD[r.id]);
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
    DECKS = []; RECS = []; DEAD = {}; RECAT = {}; ORD = { at: 0, m: {} }; store.set('distGot', []); if (k) mergeIn(k); keepLocal();
  }
  if (old) { mergeIn(old); store.set('data:' + uid, null); }
  store.set('owner', uid);
}
