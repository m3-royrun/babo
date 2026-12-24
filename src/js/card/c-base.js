/* カードゲームの共通部分 — c-base.js：マスタの受け取り・画像のキャッシュ・アカウントへの保存の土台
 * 表・関数の名前は CFG.game（horo など）から作る。各ゲームは imgWant（使う画像）・packAll・mergeIn（保存の中身）・canSync を用意する */
const ADMIN = CFG.app === 'admin';
const strs = (a, n = 12) => (Array.isArray(a) ? a : []).slice(0, n).map(x => String(x).slice(0, 80));
const canon = o => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v));
let imT;
/* 裏で中身が変わったとき：対戦中・入力中・ダイアログを開いている間は描き直さない */
function calm() { if (view !== 'game' && !$('#dlg').open && !document.activeElement?.matches('input,textarea,select')) rerender(); }
let toastT;
/* 画面に出す文の中のカード名を、日本語訳に置きかえる（まべるーむの base.js の jaT。ほかのゲームはそのまま） */
const trN = s => (typeof jaT === 'function' ? jaT(String(s)) : String(s));
function toast(m) {
  let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 2400);
}

/* カード裏面の画像の名前（管理者の下書き → 公開中 の順。なければ ''）と、使う画像ぜんぶ */
const backKey = () => { const k = ADMIN && DR.back !== undefined ? DR.back : MA.back; return okImgName(k) ? k : ''; };
/* 対戦画面のゲージの絵（おとるーむの舞台。マスタの board） */
const boardKey = () => { const k = ADMIN && DR.board !== undefined ? DR.board : MA.board; return okImgName(k) ? k : ''; };
const wantAll = () => [...imgWant(), ...(backKey() ? [['@back', backKey()]] : []), ...(boardKey() ? [['@board', boardKey()]] : [])];
const okImgName = k => typeof k === 'string' && /^[0-9a-f]{64}\.(jpg|png|webp)$/.test(k);
/* ---- 画像：置き場は master/（ゲームの名前）/img/（名前は中身の sha256）。一度受け取ったら端末の IndexedDB に置く ---- */
const IMG = {}, imgOf = {};
const imgCss = id => (IMG[id] ? `background-image:url('${IMG[id]}')` : '');
const sha256Hex = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
function idb(mode, fn) { return new Promise((ok, ng) => { const q = indexedDB.open(CFG.ns + 'img', 1); q.onupgradeneeded = () => q.result.createObjectStore('img'); q.onerror = () => ng(q.error); q.onsuccess = () => { const t = q.result.transaction('img', mode), r = fn(t.objectStore('img')); t.oncomplete = () => { q.result.close(); ok(r && r.result); }; t.onabort = t.onerror = () => { q.result.close(); ng(t.error); }; }; }); }
let imgT;
let imBusy = false, imAgain = false;
let syT, syBusy = false, syAgain = false, SY = { st: 'まだ確認していません', ok: true };
const setSY = (st, ok = true) => { SY = { st, ok }; const e = $('#syst'); if (e) e.textContent = st; document.querySelector('#nav [data-view=set]')?.classList.toggle('warn', !ok); if (view === 'set') renderSettings(); };
function saveSoon() { clearTimeout(syT); syT = setTimeout(sync, 1200); }

/* ---- マスタの状態の表示（画面の上の細い帯） ---- */
let MS = 'local';
function setMS(st, msg) {
  MS = st;
  const b = $('#mbar');
  if (b) b.innerHTML = st === 'loading' ? '<span class="mute">カード情報を確認中…</span>' : st === 'busy' ? `<span class="mute">${esc(msg)}</span>` : st === 'error' ? `<span class="bad">${esc(msg)}</span>` : st === 'empty' ? '<span class="bad">まだカード情報が公開されていません</span>' : '';
  const m = $('#mstat'); if (m && typeof msHTML === 'function') m.innerHTML = msHTML();
}
async function initMaster() {
  if (!DB.length) setMS('loading');
  try {
    const r = await SB.rpc(CFG.game + '_master_get', { p_have: MA.version });
    if (r?.data?.cards) {
      MA = { version: +r.version, cards: r.data.cards, decks: Array.isArray(r.data.decks) ? r.data.decks : [], ...(okImgName(r.data.back) ? { back: r.data.back } : {}), ...(okImgName(r.data.board) ? { board: r.data.board } : {}) };
      store.set('master', MA); buildDB();
      const had = store.get('masterIds', null), old = had && !had.some(i => i.includes('_')); // レアリティ別に分ける前の控えなら、分かれただけのカードを「新着」にしない
      noteNewCards(had, old ? DB.filter(c => !c.id.includes('_')) : DB);
      store.set('masterIds', DB.map(c => c.id));
      calm();
    }
    setMS(DB.length ? 'synced' : 'empty');
    if (typeof addStarters === 'function') addStarters();
    loadImgs();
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
function hideImg(id) { if (IMG[id]) URL.revokeObjectURL(IMG[id]); delete IMG[id]; delete imgOf[id]; }
async function loadImgs() {
  if (imBusy) { imAgain = true; return; } imBusy = true;
  try {
    const want = wantAll(), names = new Map(want), wait = new Map(); // wait：まだ端末にない画像 → それを使うカード（同じ画像は1回だけ受け取る）
    for (const id of Object.keys(IMG)) if (!names.has(id)) hideImg(id);
    let have = new Set(); try { have = new Set(await idb('readonly', s => s.getAllKeys())); } catch (e) {}
    for (const [id, key] of want) { if (imgOf[id] === key) continue; const b = have.has(key) && (await idb('readonly', s => s.get(key)).catch(() => null)); if (b) showImg(id, key, b); else wait.set(key, [...(wait.get(key) || []), id]); }
    applyBack();
    const keep = new Set(names.values()), old = [...have].filter(k => !keep.has(k)); if (old.length && want.length) await idb('readwrite', s => { old.forEach(k => s.delete(k)); }).catch(() => {});
    const need = [...wait]; let done = 0, bad = 0; const n = need.length;
    if (n && navigator.onLine) {
      await Promise.all([0, 1, 2, 3].map(async () => {
        while (need.length && bad < 8) {
          const [key, ids] = need.shift(); setMS('busy', `カード画像を受け取り中 ${done + 1} / ${n}`);
          try {
            const buf = await (await SB.download(CFG.game + '/img/' + key)).arrayBuffer(); if (await sha256Hex(buf) !== key.slice(0, 64)) throw new Error('sha');
            const b = new Blob([buf], { type: { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[key.split('.')[1]] });
            await idb('readwrite', s => s.put(b, key)).catch(() => {}); const now = new Map(wantAll()); for (const id of ids) if (now.get(id) === key) showImg(id, key, b); done++;
          } catch (e) { bad++; }
        }
      }));
      setMS(bad ? 'error' : 'synced', '受け取れなかった画像があります。開き直すと続きから受け取ります');
    }
  } catch (e) { console.warn(e); }
  applyBack(); imBusy = false; if (imAgain) { imAgain = false; loadImgs(); }
}
async function sync() {
  if (!canSync()) return;
  if (syBusy) { syAgain = true; return; } syBusy = true; setSY('保存中…');
  try {
    const got = await SB.rpc(CFG.game + '_load', {}), before = canon([DECKS, RECS]);
    mergeIn(got);
    const now = packAll(); if (!got || canon(got) !== canon(now)) await SB.rpc(CFG.game + '_save', { p_data: now });
    setSY(`アカウントに保存ずみ（${fmtDate(Date.now())}）`); if (canon([DECKS, RECS]) !== before) calm();
  } catch (e) {
    if (e?.status === 401) return location.reload();
    if (e?.code === 'offline') { setSY('このあと自動で保存します'); clearTimeout(syT); syT = setTimeout(sync, 15000); }
    else setSY(/too large/.test(e?.message || '') ? '大きすぎて保存できません（2MBまで）' : 'アカウントに保存できませんでした。あとでもう一度試します', false);
  }
  syBusy = false; if (syAgain) { syAgain = false; sync(); }
}
