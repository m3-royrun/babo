/* おとるーむ — base.js：マスタの受け取り・画像のキャッシュ・対戦記録のアカウントへの自動保存（ほろるーむの base.js と同じしくみ）
 * ばぼるーむの共用ファイルが使う名前（DB・DECKS・card・IMG・rerender など）をここで用意する。このゲームにデッキは無いので、DECKS は「機士の一覧」
 *   MA … 公開中のマスタ { version, cards }（autorica_master から読み、端末に控える） DR … 管理者用だけ。まだ公開していない変更 { cards: { ID: 情報 または null（削除） } }
 *   ENT … 2つを重ねた一覧（エンジンにもこれを渡す） DB … 画面の一覧で使う形 */
const ADMIN = CFG.app === 'admin';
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
const canon = o => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v));

/* ---- マスタの状態の表示（画面の上の細い帯） ---- */
function setMS(st, msg) {
  const b = $('#mbar'); if (b) b.innerHTML = st === 'loading' ? '<span class="mute">カード情報を確認中…</span>' : st === 'busy' ? `<span class="mute">${esc(msg)}</span>` : st === 'error' ? `<span class="bad">${esc(msg)}</span>` : st === 'empty' ? '<span class="bad">まだカード情報が公開されていません</span>' : '';
  const m = $('#mstat'); if (m && typeof msHTML === 'function') m.innerHTML = msHTML();
}
let imT;
async function initMaster() {
  if (!DB.length) setMS('loading');
  try {
    const r = await SB.rpc('autorica_master_get', { p_have: MA.version });
    if (r?.data?.cards) { MA = { version: +r.version, cards: r.data.cards }; store.set('master', MA); buildDB(); noteNewCards(store.get('masterIds', null), DB); store.set('masterIds', DB.map(c => c.id)); calm(); }
    setMS(DB.length ? 'synced' : 'empty'); loadImgs(); return true;
  } catch (e) {
    if (e?.status === 401) return location.reload();
    if (e?.code === 'offline') { setMS(DB.length ? 'synced' : 'error', '通信できません。電波のよいところで開き直してください'); clearTimeout(imT); imT = setTimeout(initMaster, 15000); } // 端末にあるカードでそのまま遊べる
    else setMS('error', 'カード情報を確認できませんでした');
    loadImgs(); return false;
  }
}
function rerender() { if (view === 'recs') renderRecs(); if (view === 'cards' && adminTab === 'cards') renderCards(); if (view === 'play') renderSetup(); if (view === 'clist') renderCardList(); }
/* 裏で中身が変わったとき：対戦中・入力中・ダイアログを開いている間は描き直さない */
function calm() { if (view !== 'game' && !$('#dlg').open && !document.activeElement?.matches('input,textarea,select')) rerender(); }
function saveFile(name, blob) { const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); }
let toastT;
function toast(m) { let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); } t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 2400); }
function showDlg(D) { if (!D.open) D.showModal(); D.tabIndex = -1; D.focus({ preventScroll: true }); }

/* ---- 画像：置き場は master/autorica/img/（名前は中身の sha256）。機士の覚醒後の絵は「ID@2」で持つ ---- */
const IMG = {}, imgOf = {};
const imgCss = id => (IMG[id] ? `background-image:url('${IMG[id]}')` : '');
const sha256Hex = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
function idb(mode, fn) { return new Promise((ok, ng) => { const q = indexedDB.open(CFG.ns + 'img', 1); q.onupgradeneeded = () => q.result.createObjectStore('img'); q.onerror = () => ng(q.error); q.onsuccess = () => { const t = q.result.transaction('img', mode), r = fn(t.objectStore('img')); t.oncomplete = () => { q.result.close(); ok(r && r.result); }; t.onabort = t.onerror = () => { q.result.close(); ng(t.error); }; }; }); }
const imgWant = () => Object.entries(ENT).flatMap(([id, e]) => [[id, e.img], [id + '@2', e.img2]]).filter(x => okImgName(x[1]));
let imgT;
function showImg(k, key, blob) { if (imgOf[k] === key && IMG[k]) return; if (IMG[k]) URL.revokeObjectURL(IMG[k]); IMG[k] = URL.createObjectURL(blob); imgOf[k] = key; if (!imgT) imgT = setTimeout(() => { imgT = 0; calm(); if (view === 'game') renderGame(); }, 900); }
function hideImg(k) { if (IMG[k]) URL.revokeObjectURL(IMG[k]); delete IMG[k]; delete imgOf[k]; }
let imBusy = false, imAgain = false;
async function loadImgs() {
  if (imBusy) { imAgain = true; return; } imBusy = true;
  try {
    const want = imgWant(), names = new Set(want.map(x => x[0])), need = []; for (const k of Object.keys(IMG)) if (!names.has(k)) hideImg(k);
    let have = new Set(); try { have = new Set(await idb('readonly', s => s.getAllKeys())); } catch (e) {}
    for (const [k, key] of want) { if (imgOf[k] === key) continue; const b = have.has(key) && (await idb('readonly', s => s.get(key)).catch(() => null)); if (b) showImg(k, key, b); else need.push([k, key]); }
    let bad = 0, done = 0; const n = need.length;
    if (n && navigator.onLine) {
      await Promise.all([0, 1, 2].map(async () => {
        while (need.length && bad < 6) {
          const [k, key] = need.shift(); setMS('busy', `カード画像を受け取り中 ${done + 1} / ${n}`);
          try { const buf = await (await SB.download('autorica/img/' + key)).arrayBuffer(); if (await sha256Hex(buf) !== key.slice(0, 64)) throw new Error('sha'); const b = new Blob([buf], { type: { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[key.split('.')[1]] }); await idb('readwrite', s => { s.put(b, key); }).catch(() => {}); showImg(k, key, b); done++; } catch (e) { bad++; }
        }
      }));
      setMS(bad ? 'error' : 'synced', '受け取れなかった画像があります。開き直すと続きから受け取ります');
    }
  } catch (e) { console.warn(e); }
  imBusy = false; if (imAgain) { imAgain = false; loadImgs(); }
}

/* ---- 対戦記録のアカウントへの保存（autorica_saves）。2台の内容は id ごとに新しいほうを残して合わせる ---- */
const strs = (a, n = 12) => (Array.isArray(a) ? a : []).slice(0, n).map(x => String(x).slice(0, 80));
let RECAT = store.get('recAt', {}), DEAD = store.get('dead', {}); // DEAD … 消した記録 { id: 時刻 }。ほかの端末から戻ってこないように
let syT, syBusy = false, syAgain = false, SY = { st: 'まだ確認していません', ok: true };
const setSY = (st, ok = true) => { SY = { st, ok }; const e = $('#syst'); if (e) e.textContent = st; const b = $('#bkopen'); if (b) b.classList.toggle('warn', !ok); };
function saveSoon() { clearTimeout(syT); syT = setTimeout(sync, 1200); }
const packAll = () => ({ v: 1, recs: RECS, dead: DEAD, recAt: RECAT });
function keepLocal() { store.set('vbsim.recs', RECS); store.set('dead', DEAD); store.set('recAt', RECAT); }
function mergeIn(j) { // サーバーのものもデータとして形を確かめる
  if (!j || typeof j !== 'object') return;
  for (const [k, v] of Object.entries(j.dead && typeof j.dead === 'object' ? j.dead : {}).slice(0, 5000)) DEAD[k.slice(0, 80)] = Math.max(DEAD[k] || 0, +v || 1);
  const m = new Map(RECS.map(r => [r.id, r])), ra = j.recAt && typeof j.recAt === 'object' ? j.recAt : {};
  for (const o of (Array.isArray(j.recs) ? j.recs : []).slice(0, 20000)) { const r = normRecIn(o); if (r && (!m.has(r.id) || (+ra[r.id] || 0) > (RECAT[r.id] || 0))) { m.set(r.id, r); if (+ra[r.id]) RECAT[r.id] = +ra[r.id]; } }
  RECS = [...m.values()].filter(r => !DEAD[r.id]); keepLocal();
}
async function sync() {
  if (ADMIN) return; if (syBusy) { syAgain = true; return; } syBusy = true; setSY('保存中…');
  try {
    const got = await SB.rpc('autorica_load', {}), was = canon(RECS); mergeIn(got); const now = packAll(); if (!got || canon(got) !== canon(now)) await SB.rpc('autorica_save', { p_data: now });
    setSY(`アカウントに保存ずみ（${fmtDate(Date.now())}）`); if (canon(RECS) !== was) calm();
  } catch (e) {
    if (e?.status === 401) return location.reload();
    if (e?.code === 'offline') { setSY('このあと自動で保存します'); clearTimeout(syT); syT = setTimeout(sync, 15000); } else setSY(/too large/.test(e?.message || '') ? '大きすぎて保存できません（2MBまで）' : 'アカウントに保存できませんでした。あとでもう一度試します', false);
  }
  syBusy = false; if (syAgain) { syAgain = false; sync(); }
}
/* 1台を2人で使うとき：ログインした人が変わったら、前の人の分をしまって入れかえる */
function ownerCheck() {
  const uid = SB.session?.uid, was = store.get('owner', null); if (!uid) return;
  if (was && was !== uid) { store.set('keep:' + was, packAll()); const k = store.get('keep:' + uid, null); RECS = []; DEAD = {}; RECAT = {}; if (k) mergeIn(k); keepLocal(); store.set('game', null); }
  store.set('owner', uid);
}
