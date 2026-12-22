/* ほろるーむ — base.js：カード・デッキ・画像・マスタと、アカウントへの自動保存（ばぼるーむの 02-data.js にあたる）
 * ばぼるーむの共用ファイル（対戦記録・配布・更新履歴など）が使う名前（DB・DECKS・card・saveDecks・imgCss・rerender など）をここで用意する
 *   MA  … 公開中のマスタ { version, cards: { 番号: 情報 }, decks: はじめのデッキ }（horo_master から読み、端末に控える）
 *   DR  … 管理者用だけ。まだ公開していない変更 { cards: { 番号: 情報 または null（削除） } }
 *   ENT … 2つを重ねた一覧。情報 = { l: カード1行, img: 画像の名前, kana, rar, set, il, rc: 新しい種族, tx: 公式の効果の文, miss: 効果コードの確認が必要な所, ok }
 *   DB  … 画面で使うカードの配列。エンジン用の項目（n k c cost pow b r tr fx）と、共用ファイル用の項目（no name type rar text aff）を両方持つ */
const ADMIN = CFG.app === 'admin';
let MA = store.get('master', null) || { version: 0, cards: {}, decks: [] };
let DR = (ADMIN && store.get('draft', null)) || { cards: {} };
let ENT = {}, DB = [], BY = {}, PRESETS = [];
let G = null; // いまの対戦（共用ファイルが見る形）：{ mode, over: { winner } | null, online: { role, me, ended } | null }
const card = id => BY[id];
/* カードの並べ方：ホロビト → ワザ、コストの小さい順、名前順（よみがながあればそれで） */
const cardOrd = (a, b) => (a.k === 'W') - (b.k === 'W') || a.cost - b.cost || (BY[a.id]?.pos || a.n).localeCompare(BY[b.id]?.pos || b.n, 'ja') || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const okImgName = k => typeof k === 'string' && /^[0-9a-f]{64}\.(jpg|png|webp)$/.test(k);
const idOk = id => /^[A-Z]+\d*-\d{3}$/.test(id);
/* マスタも外から来たデータ。形と長さを確かめたものだけ使う */
function okEnt(id, e) {
  if (!e || typeof e !== 'object' || typeof e.l !== 'string' || e.l.length > 600) return false;
  const c = parseCardLine(e.l);
  return c.id === id && idOk(id) && !!c.n && c.n.length <= 40 && ['H', 'W'].includes(c.k) && ['R', 'G', 'B'].includes(c.c) && c.cost >= 0 && c.cost <= 20 && c.pow >= 0 && c.pow <= 50000 && (!e.img || okImgName(e.img));
}
const okPreset = d => d && typeof d.id === 'string' && typeof d.n === 'string' && d.cards && typeof d.cards === 'object' && Object.entries(d.cards).every(([i, n]) => idOk(i) && Number.isInteger(n) && n > 0 && n <= 4);
const strs = (a, n = 12) => (Array.isArray(a) ? a : []).slice(0, n).map(x => String(x).slice(0, 80));
function buildDB() {
  ENT = {};
  for (const [id, e] of Object.entries(MA.cards || {})) if (okEnt(id, e)) ENT[id] = e;
  for (const [id, e] of Object.entries(DR.cards)) if (e) ENT[id] = e; else delete ENT[id];
  BY = {};
  for (const [id, e] of Object.entries(ENT)) {
    const c = parseCardLine(e.l);
    if (c.r && !RACES[c.r]) RACES[c.r] = Array.isArray(e.rc) ? [String(e.rc[0] || '').slice(0, 20), String(e.rc[1] || c.r[0]).slice(0, 1)] : ['', c.r[0]];
    c.edited = id in DR.cards;
    c.rars = strs(e.rar); c.set = strs(e.set);
    c.no = id; c.name = c.n; c.type = c.k === 'W' ? 'event' : 'char'; c.rar = c.rars.join('/'); c.aff = raceN(c.r);
    c.pos = String(e.kana || '').slice(0, 60); c.grade = strs(e.il).join(' '); /* 検索用：読みがな・イラスト */
    /* 効果の文：公式の文（取り込んだもの）をそのまま。まだ無いカードだけ、効果コードから作った要約を出す */
    const tx = typeof e.tx === 'string' ? e.tx.slice(0, 1500).trim() : '';
    c.sum = !tx && !!c.fx; c.text = tx ? tx.replace(/\s*●/g, '\n●').trim() : descFx(c).map(x => '・' + x).join('\n');
    BY[id] = c;
  }
  DB = Object.values(BY).sort(byNo);
  PRESETS = (Array.isArray(DR.decks) ? DR.decks : Array.isArray(MA.decks) ? MA.decks : []).filter(okPreset);
}
const canon = o => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v));

/* ---- マスタの状態の表示（画面の上の細い帯） ---- */
let MS = 'local';
function setMS(st, msg) {
  MS = st;
  const b = $('#mbar');
  if (b) b.innerHTML = st === 'loading' ? '<span class="mute">カード情報を確認中…</span>' : st === 'busy' ? `<span class="mute">${esc(msg)}</span>` : st === 'error' ? `<span class="bad">${esc(msg)}</span>` : st === 'empty' ? '<span class="bad">まだカード情報が公開されていません</span>' : '';
  const m = $('#mstat'); if (m && typeof msHTML === 'function') m.innerHTML = msHTML();
}
let imT;
async function initMaster() {
  if (!DB.length) setMS('loading');
  try {
    const r = await SB.rpc('horo_master_get', { p_have: MA.version });
    if (r?.data?.cards) {
      MA = { version: +r.version, cards: r.data.cards, decks: Array.isArray(r.data.decks) ? r.data.decks : [] };
      store.set('master', MA); buildDB();
      noteNewCards(store.get('masterIds', null), DB);
      store.set('masterIds', DB.map(c => c.id));
      calm();
    }
    setMS(DB.length ? 'synced' : 'empty');
    addStarters(); loadImgs();
    return true;
  } catch (e) {
    if (e?.status === 401) return location.reload();
    /* つながらない時は何も出さず、少し待ってもう一度（端末にあるカードでそのまま遊べる） */
    if (e?.code === 'offline') { setMS(DB.length ? 'synced' : 'error', '通信できません。電波のよいところで開き直してください'); clearTimeout(imT); imT = setTimeout(initMaster, 15000); }
    else setMS('error', 'カード情報を確認できませんでした');
    loadImgs();
    return false;
  }
}
function rerender() {
  if (view === 'recs') renderRecs();
  if (view === 'cards') { if (adminTab === 'cards') renderCards(); }
  if (view === 'decks') renderDecksKeep();
  if (view === 'play') renderSetup();
  if (view === 'clist') renderCardList();
}
/* 裏で中身が変わったとき：対戦中・入力中・ダイアログを開いている間は描き直さない */
function calm() { if (view !== 'game' && !$('#dlg').open && !document.activeElement?.matches('input,textarea,select')) rerender(); }
function saveFile(name, blob) {
  const u = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = u; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000);
}
let toastT;
function toast(m) {
  let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 2400);
}
function showDlg(D) { if (!D.open) D.showModal(); D.tabIndex = -1; D.focus({ preventScroll: true }); }

/* ---- 画像：置き場は master/horo/img/（名前は中身の sha256）。一度受け取ったら端末の IndexedDB に置く ---- */
const IMG = {}, imgOf = {};
const imgCss = id => (IMG[id] ? `background-image:url('${IMG[id]}')` : '');
const sha256Hex = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
function idb(mode, fn) { return new Promise((ok, ng) => { const q = indexedDB.open(CFG.ns + 'img', 1); q.onupgradeneeded = () => q.result.createObjectStore('img'); q.onerror = () => ng(q.error); q.onsuccess = () => { const t = q.result.transaction('img', mode), r = fn(t.objectStore('img')); t.oncomplete = () => { q.result.close(); ok(r && r.result); }; t.onabort = t.onerror = () => { q.result.close(); ng(t.error); }; }; }); }
let imgT;
function showImg(id, key, blob) { // 対戦中の盤面には、その場で絵を入れる。ほかの画面はまとめて描き直す
  if (imgOf[id] === key && IMG[id]) return;
  if (IMG[id]) URL.revokeObjectURL(IMG[id]);
  IMG[id] = URL.createObjectURL(blob); imgOf[id] = key;
  document.querySelectorAll(`.cd[data-cid="${CSS.escape(id)}"]`).forEach(c => { c.querySelector('img')?.remove(); c.classList.add('im'); const i = new Image(); i.alt = ''; i.src = IMG[id]; c.prepend(i); });
  if (!imgT) imgT = setTimeout(() => { imgT = 0; calm(); }, 900);
}
function hideImg(id) { if (IMG[id]) URL.revokeObjectURL(IMG[id]); delete IMG[id]; delete imgOf[id]; }
let imBusy = false, imAgain = false;
async function loadImgs() {
  if (imBusy) { imAgain = true; return; } imBusy = true;
  try {
    for (const id of Object.keys(IMG)) if (!ENT[id]?.img) hideImg(id);
    let have = new Set(); try { have = new Set(await idb('readonly', s => s.getAllKeys())); } catch (e) {}
    const want = Object.entries(ENT).filter(([, e]) => okImgName(e.img)), need = [];
    for (const [id, e] of want) { if (imgOf[id] === e.img) continue; const b = have.has(e.img) && (await idb('readonly', s => s.get(e.img)).catch(() => null)); if (b) showImg(id, e.img, b); else need.push([id, e.img]); }
    const keep = new Set(want.map(([, e]) => e.img)), old = [...have].filter(k => !keep.has(k)); if (old.length && want.length) await idb('readwrite', s => { old.forEach(k => s.delete(k)); }).catch(() => {});
    let done = 0, bad = 0; const n = need.length;
    if (n && navigator.onLine) {
      await Promise.all([0, 1, 2, 3].map(async () => {
        while (need.length && bad < 8) {
          const [id, key] = need.shift(); setMS('busy', `カード画像を受け取り中 ${done + 1} / ${n}`);
          try {
            const buf = await (await SB.download('horo/img/' + key)).arrayBuffer(); if (await sha256Hex(buf) !== key.slice(0, 64)) throw new Error('sha');
            const b = new Blob([buf], { type: { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[key.split('.')[1]] });
            await idb('readwrite', s => s.put(b, key)).catch(() => {}); if (ENT[id]?.img === key) showImg(id, key, b); done++;
          } catch (e) { bad++; }
        }
      }));
      setMS(bad ? 'error' : 'synced', '受け取れなかった画像があります。開き直すと続きから受け取ります');
    }
  } catch (e) { console.warn(e); }
  imBusy = false; if (imAgain) { imAgain = false; loadImgs(); }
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

/* ---- アカウントへの保存（horo_saves）。2台の内容は id ごとに新しいほうを残して合わせる ---- */
let RECAT = store.get('recAt', {}), ORD = store.get('ord', { at: 0, m: {} });
let syT, syBusy = false, syAgain = false, SY = { st: 'まだ確認していません', ok: true };
const setSY = (st, ok = true) => { SY = { st, ok }; const e = $('#syst'); if (e) e.textContent = st; const b = $('#bkopen'); if (b) b.classList.toggle('warn', !ok); };
function noteOrder() { const m = Object.fromEntries(DECKS.filter(d => d.order != null).map(d => [d.id, d.order])); if (canon(m) !== canon(ORD.m)) { ORD = { at: Date.now(), m }; store.set('ord', ORD); } }
function saveSoon() { clearTimeout(syT); syT = setTimeout(sync, 1200); }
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
async function sync() {
  if (syBusy) { syAgain = true; return; } syBusy = true; setSY('保存中…');
  try {
    const got = await SB.rpc('horo_load', {}), before = canon([DECKS, RECS]);
    mergeIn(got);
    const now = packAll(); if (!got || canon(got) !== canon(now)) await SB.rpc('horo_save', { p_data: now });
    setSY(`アカウントに保存ずみ（${fmtDate(Date.now())}）`); if (canon([DECKS, RECS]) !== before) calm();
  } catch (e) {
    if (e?.status === 401) return location.reload();
    if (e?.code === 'offline') { setSY('このあと自動で保存します'); clearTimeout(syT); syT = setTimeout(sync, 15000); }
    else setSY(/too large/.test(e?.message || '') ? '大きすぎて保存できません（2MBまで）' : 'アカウントに保存できませんでした。あとでもう一度試します', false);
  }
  syBusy = false; if (syAgain) { syAgain = false; sync(); }
}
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
