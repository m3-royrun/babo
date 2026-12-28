/* おとるーむ — base.js：マスタの受け取り・画像のキャッシュ・対戦記録のアカウントへの自動保存（ほろるーむの base.js と同じしくみ）
 * ばぼるーむの共用ファイルが使う名前（DB・DECKS・card・IMG・rerender など）をここで用意する。このゲームにデッキは無いので、DECKS は「機士の一覧」
 *   MA … 公開中のマスタ { version, cards }（autorica_master から読み、端末に控える） DR … 管理者用だけ。まだ公開していない変更 { cards: { ID: 情報 または null（削除） } }
 *   ENT … 2つを重ねた一覧（エンジンにもこれを渡す） DB … 画面の一覧で使う形 */
let MA = store.get('master', null) || { version: 0, cards: {} }, DR = (ADMIN && store.get('draft', null)) || { cards: {} };
let ENT = {}, DB = [], BY = {}, DECKS = [], G = null; // G … いまの対戦（共用ファイルが見る形）{ mode, over: { winner } | null, online }
const card = id => BY[id], saveDecks = () => {};
const ORDT = { M: 0, A: 1, X: 2, G: 3 };
const noStr = c => (c.t === 'A' ? ATN[c.at] + c.no : c.t === 'X' ? 'X' : c.t === 'M' ? `速度${c.sp}` : '');
const cardOrd = (a, b) => ORDT[a.t] - ORDT[b.t] || (b.at || '').localeCompare(a.at || '') || (a.no || 0) - (b.no || 0) || (b.sp || 0) - (a.sp || 0);
function buildDB() {
  ENT = {};
  for (const [id, e] of Object.entries(MA.cards || {})) if (!cardErr(id, e).length) ENT[id] = pickKeys(e);
  for (const [id, e] of Object.entries(DR.cards)) if (e) ENT[id] = e; else delete ENT[id];
  DB = Object.entries(ENT).sort((a, b) => cardOrd(a[1], b[1]) || (a[0] < b[0] ? -1 : 1)).map(([id, e]) => ({ id, e, name: e.n, no: noStr(e), type: 'char', rar: '', aff: TYN[e.t] + (ATN[e.at] || ''), pos: '', grade: e.n2 || '', text: ['1', '2'].map(k => e['x' + k] || descFx(e['f' + k])).join(' '), edited: id in DR.cards }));
  BY = Object.fromEntries(DB.map(c => [c.id, c]));
  DECKS = DB.filter(c => c.e.t === 'M').map(c => ({ id: c.id, name: c.name }));
}

const imgWant = () => Object.entries(ENT).flatMap(([id, e]) => [[id, e.img], [id + '@2', e.img2]]).filter(x => okImgName(x[1]));
function showImg(k, key, blob) { if (imgOf[k] === key && IMG[k]) return; if (IMG[k]) URL.revokeObjectURL(IMG[k]); IMG[k] = URL.createObjectURL(blob); imgOf[k] = key; if (k === '@board' && typeof drawBoard === 'function') drawBoard(); if (!imgT) imgT = setTimeout(() => { imgT = 0; calm(); if (view === 'game') renderGame(); }, 900); }
const canSync = () => !ADMIN;
let RECAT = store.get('recAt', {}), DEAD = store.get('dead', {});
const packAll = () => ({ v: 1, recs: RECS, dead: DEAD, recAt: RECAT, ...(typeof Own === 'undefined' ? {} : { own: Own.pack() }) });
function keepLocal() { store.set('vbsim.recs', RECS); store.set('dead', DEAD); store.set('recAt', RECAT); }
function mergeIn(j) { // サーバーのものもデータとして形を確かめる
  if (!j || typeof j !== 'object') return;
  for (const [k, v] of Object.entries(j.dead && typeof j.dead === 'object' ? j.dead : {}).slice(0, 5000)) DEAD[k.slice(0, 80)] = Math.max(DEAD[k] || 0, +v || 1);
  const m = new Map(RECS.map(r => [r.id, r])), ra = j.recAt && typeof j.recAt === 'object' ? j.recAt : {};
  for (const o of (Array.isArray(j.recs) ? j.recs : []).slice(0, 20000)) { const r = normRecIn(o); if (r && (!m.has(r.id) || (+ra[r.id] || 0) > (RECAT[r.id] || 0))) { m.set(r.id, r); if (+ra[r.id]) RECAT[r.id] = +ra[r.id]; } }
  if (typeof Own !== 'undefined') Own.merge(j.own);
  RECS = [...m.values()].filter(r => !DEAD[r.id]); keepLocal();
}
/* 1台を2人で使うとき：ログインした人が変わったら、前の人の分をしまって入れかえる */
function ownerCheck() {
  const uid = SB.session?.uid, was = store.get('owner', null); if (!uid) return;
  if (was && was !== uid) { store.set('keep:' + was, packAll()); const k = store.get('keep:' + uid, null); RECS = []; DEAD = {}; RECAT = {}; if (typeof Own !== 'undefined') Own.reset(); if (k) mergeIn(k); keepLocal(); store.set('game', null); }
  store.set('owner', uid);
}
