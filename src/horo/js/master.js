/* ほろるーむ — master.js：カードの一覧と画像（ユーザー用・管理者用で共通）
 *   MA  … 公開中のマスタ { version, cards: { 番号: 情報 }, decks }。Supabase の horo_master から読み、端末に控える
 *   DR  … 管理者用だけ。まだ公開していない変更 { cards: { 番号: 情報 または null（削除） }, decks }
 *   ENT … 上の2つを重ねた、いま使う一覧。情報 = { l: カード1行, img: 画像の名前, kana, rar, set, il, rc: 新しい種族, tx・miss: 確認が必要な効果, ok }
 *   画像 … 置き場は master/horo/img/（名前は中身の sha256）。一度受け取ったら端末の IndexedDB に置く */
let MA = store.get('master', { version: 0, cards: {}, decks: [] });
let DR = ADMIN ? store.get('draft', { cards: {} }) : { cards: {} };
let ENT = {}, DB = {}, LIST = [], PRESETS = [];
const IMG = {}, okImgName = k => typeof k === 'string' && /^[0-9a-f]{64}\.(jpg|png|webp)$/.test(k);
/* マスタも外から来たデータ。形と長さを確かめたものだけ使う */
function okEnt(id, e) {
  if (!e || typeof e !== 'object' || typeof e.l !== 'string' || e.l.length > 600) return false;
  const c = parseCardLine(e.l);
  return c.id === id && /^[A-Z]+\d*-\d{3}$/.test(id) && c.n && c.n.length <= 40 && 'HW'.includes(c.k) && c.k && 'RGB'.includes(c.c) && c.c && c.cost >= 0 && c.cost <= 20 && c.pow >= 0 && c.pow <= 50000 && (!e.img || okImgName(e.img));
}
const okDeck = d => d && typeof d.id === 'string' && typeof d.n === 'string' && d.cards && typeof d.cards === 'object' && Object.entries(d.cards).every(([i, n]) => /^[A-Z]+\d*-\d{3}$/.test(i) && Number.isInteger(n) && n > 0 && n <= 4);
function buildDB() {
  ENT = {};
  for (const [id, e] of Object.entries(MA.cards)) if (okEnt(id, e)) ENT[id] = e;
  for (const [id, e] of Object.entries(DR.cards)) if (e) ENT[id] = e; else delete ENT[id];
  DB = {};
  for (const [id, e] of Object.entries(ENT)) {
    const c = parseCardLine(e.l);
    if (c.r && !RACES[c.r]) RACES[c.r] = Array.isArray(e.rc) ? [String(e.rc[0] || '').slice(0, 20), String(e.rc[1] || c.r[0]).slice(0, 1)] : ['', c.r[0]];
    DB[id] = id in DR.cards ? { ...c, edited: true } : c;
  }
  LIST = Object.values(DB).sort((a, b) => (a.id < b.id ? -1 : 1));
  PRESETS = (DR.decks || MA.decks || []).filter(okDeck);
}
async function fetchMaster() {
  try {
    const r = await SB.rpc('horo_master_get', { p_have: MA.version });
    if (r?.data && r.data.cards) { MA = { version: +r.version, cards: r.data.cards, decks: Array.isArray(r.data.decks) ? r.data.decks : [] }; store.set('master', MA); buildDB(); calm(); }
    loadImgs(); return true;
  } catch (e) { if (e?.status === 401) HORO.logout(); loadImgs(); return false; }
}

/* ---- 画像 ---- */
function idb(mode, fn) { return new Promise((ok, ng) => { const q = indexedDB.open(CFG.ns + 'img', 1); q.onupgradeneeded = () => q.result.createObjectStore('img'); q.onerror = () => ng(q.error); q.onsuccess = () => { const t = q.result.transaction('img', mode), r = fn(t.objectStore('img')); t.oncomplete = () => { q.result.close(); ok(r && r.result); }; t.onabort = t.onerror = () => { q.result.close(); ng(t.error); }; }; }); }
const sha256Hex = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
const imgOf = {}; // 番号 → いま表示している画像の名前
function showImg(id, key, blob) { // 画面にもう出ているカードにも、その場で絵を入れる
  if (imgOf[id] === key && IMG[id]) return;
  if (IMG[id]) URL.revokeObjectURL(IMG[id]);
  IMG[id] = URL.createObjectURL(blob); imgOf[id] = key;
  document.querySelectorAll(`.cd[data-cid="${CSS.escape(id)}"]`).forEach(c => { c.querySelector('img')?.remove(); c.classList.add('im'); const i = new Image(); i.alt = ''; i.src = IMG[id]; c.prepend(i); });
}
function hideImg(id) { if (IMG[id]) URL.revokeObjectURL(IMG[id]); delete IMG[id]; delete imgOf[id]; }
let imBusy = false, imAgain = false;
async function loadImgs() {
  if (imBusy) { imAgain = true; return; } imBusy = true;
  const pst = t => { const e = $('#pst'); if (e) e.textContent = t; };
  try {
    for (const id of Object.keys(IMG)) if (!ENT[id]?.img) hideImg(id);
    let have = new Set(); try { have = new Set(await idb('readonly', s => s.getAllKeys())); } catch {}
    const want = Object.entries(ENT).filter(([, e]) => okImgName(e.img)), need = [];
    for (const [id, e] of want) { if (imgOf[id] === e.img) continue; const b = have.has(e.img) && (await idb('readonly', s => s.get(e.img)).catch(() => null)); if (b) showImg(id, e.img, b); else need.push([id, e.img]); }
    const keep = new Set(want.map(([, e]) => e.img)), old = [...have].filter(k => !keep.has(k)); if (old.length && want.length) await idb('readwrite', s => { old.forEach(k => s.delete(k)); }).catch(() => {});
    let done = 0, bad = 0; const n = need.length;
    await Promise.all([0, 1, 2, 3].map(async () => {
      while (need.length && bad < 8) {
        const [id, key] = need.shift(); pst(`カード画像を受け取り中 ${done + 1} / ${n}`);
        try {
          const buf = await (await SB.download('horo/img/' + key)).arrayBuffer(); if (await sha256Hex(buf) !== key.slice(0, 64)) throw new Error('sha');
          const b = new Blob([buf], { type: { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[key.split('.')[1]] });
          await idb('readwrite', s => s.put(b, key)).catch(() => {}); if (ENT[id]?.img === key) showImg(id, key, b); done++;
        } catch { bad++; }
      }
    }));
    pst(bad ? `受け取れなかった画像があります。開き直すと続きから受け取ります` : '');
  } catch (e) { console.warn(e); }
  imBusy = false; if (imAgain) { imAgain = false; loadImgs(); }
}
