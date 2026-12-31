/* バボカ!!BREAK 対戦シミュレーター — 02-data.js
 * カード・デッキ・画像（端末内）と、マスタ（Supabase）のキャッシュ
 *   ・マスタ（カードの一覧と画像）は Supabase の master 置き場にあり、版番号（master_meta.version）が上がったときだけ取り直す
 *   ・取ってきたマスタは端末に保存（キャッシュ）するので、通信できなくても遊べる
 *   ・デッキと対戦記録は端末に保存し、ユーザー用はアカウントにも自動で保存する（16q-sync.js・16r-merge.js）
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* ========== データ（カード・デッキ） ========== */
let DB = store.get('vbsim.cards', null) || [];
const isSampleDeck = d =>
  Object.keys(d.cards || {}).some(id => /^SMP-/.test(id)) && /^サンプル/.test(d.name || '');
const loadDecks = () => (store.get('vbsim.decks', null) || []).filter(d => d && d.id && !isSampleDeck(d));
let DECKS = loadDecks();
const junkName = n => /^\s*\/|:\/\/|\/\s*$|\.(js|css|php|json)\b/i.test(String(n || ''));
DB = DB.filter(c => c && !junkName(c.name));
/* デッキを保存する。同じアプリを2つ開いている時（タブ2つなど）、古い一覧のまま保存して
   ほかの画面で作ったデッキを消してしまわないように、端末にあってこの画面が知らないデッキは残す。
   この画面で消したデッキ（deckGone）だけは戻さない */
const deckGone = new Set();
const saveDB = () => store.set('vbsim.cards', DB),
  saveDecks = () => {
    const mine = new Set(DECKS.map(d => d.id));
    for (const d of loadDecks()) if (!mine.has(d.id) && !deckGone.has(d.id)) DECKS.push(d);
    store.set('vbsim.decks', DECKS);
    if (typeof noteOrder === 'function') { noteOrder(); saveSoon(); } /* ユーザー用だけ：アカウントにも保存 */
  };
const card = id => DB.find(c => c.id === id);
const docId = id =>
  String(id)
    .replace(/[^A-Za-z0-9_\-.~:@]/g, c => '+' + c.codePointAt(0).toString(16))
    .slice(0, 190) || 'x';

/* ========== 画像（端末内の IndexedDB にキャッシュ） ========== */
/* IMG[カードID] = data URL。IMGK[カードID] = その画像のマスタでの置き場（img/<sha256>.jpg） */
const IMG = {},
  IMGK = {};
let idb = null;
const okImg = d => typeof d === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(d);
const isData = d => typeof d === 'string' && d.startsWith('data:');
const okImgKey = k => typeof k === 'string' && /^img\/[0-9a-f]{64}\.(jpg|png|webp)$/.test(k);
function idbOpen() {
  return new Promise(r => {
    try {
      const q = indexedDB.open(CFG.ns + 'vbsim', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('img');
      q.onsuccess = () => {
        idb = q.result;
        r();
      };
      q.onerror = () => r();
    } catch (e) {
      r();
    }
  });
}
function setImg(id, d, key) {
  if (!okImg(d)) return;
  IMG[id] = d;
  if (key) IMGK[id] = key;
  else delete IMGK[id];
  try {
    idb && idb.transaction('img', 'readwrite').objectStore('img').put({ d, k: key || '' }, id);
  } catch (e) {}
}
function delImg(id) {
  delete IMG[id];
  delete IMGK[id];
  try {
    idb && idb.transaction('img', 'readwrite').objectStore('img').delete(id);
  } catch (e) {}
}
function loadImgs() {
  return new Promise(r => {
    try {
      const st = idb.transaction('img').objectStore('img'),
        q = st.openCursor();
      q.onsuccess = () => {
        const c = q.result;
        if (c) {
          const v = c.value;
          if (v && okImg(v.d)) {
            IMG[c.key] = v.d;
            if (v.k) IMGK[c.key] = v.k;
          }
          c.continue();
        } else r();
      };
      q.onerror = () => r();
    } catch (e) {
      r();
    }
  });
}
const imgCss = id => (okImg(IMG[id]) ? `background-image:url('${IMG[id]}')` : '');
function b64Blob(d) {
  const [h, b] = d.split(',');
  const t = h.slice(5, h.indexOf(';'));
  const bin = atob(b),
    u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Blob([u], { type: t });
}
const blobData = b =>
  new Promise((ok, ng) => {
    const fr = new FileReader();
    fr.onload = () => ok(fr.result);
    fr.onerror = () => ng(fr.error);
    fr.readAsDataURL(b);
  });

/* ========== マスタ（Supabase）のキャッシュ ========== */
/* マスタから来たカードは「データ」として扱う：形と長さを確かめ、知らない項目は捨てる */
const MAXLEN = { id: 60, no: 40, name: 60, aff: 80, grade: 20, pos: 40, text: 3000, rar: 20 };
function masterCard(o) {
  if (!o || typeof o !== 'object') return null;
  const s = (k, d = '') => String(o[k] ?? d).slice(0, MAXLEN[k] || 200);
  const c = {
    id: s('id'),
    no: s('no'),
    name: s('name'),
    type: o.type === 'event' ? 'event' : 'char',
    aff: s('aff'),
    grade: s('grade'),
    pos: s('pos'),
    text: s('text'),
    ph: Array.isArray(o.ph) ? o.ph.filter(p => Object.prototype.hasOwnProperty.call(PH, p)) : [],
  };
  if (!c.id || !c.name || junkName(c.name)) return null;
  for (const k of P) {
    const v = o[k];
    c[k] = c.type === 'event' || v == null || v === '' ? null : Number.isFinite(+v) ? Math.max(-9, Math.min(99, Math.trunc(+v))) : null;
  }
  if (o.rar) c.rar = s('rar').trim();
  if (okImgKey(o.imgKey)) c.imgKey = o.imgKey;
  return c;
}
let MASTER = store.get('vbsim.masterMeta', null); /* { version, sha256, at } 端末にあるマスタの版（状態の表示 setMS は 02b-master-common.js） */
async function fetchMeta() {
  const rows = await SB.select('master_meta', 'select=version,sha256,card_count,updated_at&id=eq.1');
  return rows && rows[0] ? rows[0] : null;
}
/* マスタの cards.json を取ってきて、版の sha256 と一致するか確かめてから使う */
let CBACK = store.get('vbsim.back', ''), // 公開中のカード裏面の画像の置き場（なければ ''）
  backNew = ''; // いま取ってきたマスタの裏面
async function fetchMasterCards(meta) {
  const blob = await SB.download('cards.json');
  const buf = await blob.arrayBuffer();
  const h = await sha256Hex(buf);
  if (h !== meta.sha256) throw new Error('マスタの中身が版と一致しません（公開の途中かもしれません）');
  const j = JSON.parse(new TextDecoder().decode(buf));
  if (!j || !Array.isArray(j.cards)) throw new Error('マスタの形がちがいます');
  backNew = okImgKey(j.back) ? j.back : '';
  const seen = new Set(),
    out = [];
  for (const o of j.cards) {
    const c = masterCard(o);
    if (c && !seen.has(c.id)) {
      seen.add(c.id);
      out.push(c);
    }
  }
  return out;
}
/* 起動時・ときどき：版を確かめて、上がっていたら取り直す */
let masterBusy = false;
async function initMaster(force) {
  if (masterBusy) return;
  masterBusy = true;
  try {
    if (!DB.length) setMS('loading');
    let meta;
    try {
      meta = await fetchMeta();
    } catch (e) {
      setMS(e && e.code === 'offline' ? 'offline' : 'error', e && e.code === 'offline' ? '' : 'カード情報を確認できませんでした');
      return;
    }
    if (!meta || !meta.version) {
      setMS(DB.length ? 'synced' : 'empty');
      return;
    }
    /* 前の版のカードIDをまだ覚えていない端末は、いまの端末のカードを前の版とする（新着の見分けに使う） */
    if (!store.get('vbsim.masterIds', null) && MASTER && DB.length && (typeof isDirty !== 'function' || !isDirty()))
      store.set('vbsim.masterIds', DB.map(c => c.id));
    const same = MASTER && MASTER.version === meta.version && MASTER.sha256 === meta.sha256 && DB.length;
    /* 管理者アプリで、まだ公開していない変更があるときは上書きしない（20-publish.js が判断する） */
    if (!same && typeof masterCanReplace === 'function' && !masterCanReplace(meta)) {
      setMS('synced');
      return;
    }
    if (!same || force) {
      setMS('busy', 'カード情報を更新中…');
      const list = await fetchMasterCards(meta);
      /* 前の版になかったカードを「カード」タブの新着にする（16e-changelog.js） */
      noteNewCards(store.get('vbsim.masterIds', null), list);
      store.set('vbsim.masterIds', list.map(c => c.id));
      DB = list;
      saveDB();
      CBACK = backNew;
      store.set('vbsim.back', CBACK);
      MASTER = { version: meta.version, sha256: meta.sha256, at: Date.now() };
      store.set('vbsim.masterMeta', MASTER);
      if (typeof masterReplaced === 'function') masterReplaced();
      rerender();
      if (view === 'game') renderGame();
    }
    setMS('synced');
    syncImgs();
    receiveDist();
    loadLogs();
  } catch (e) {
    setMS('error', (e && e.message) || 'カード情報を読み込めませんでした');
  } finally {
    masterBusy = false;
  }
}
/* 画像：マスタの imgKey とちがう（または無い）ものだけ取ってくる。中身は sha256 で確かめる */
let imgBusy = false;
/* マスタの画像を1枚取ってきて、端末に置く */
const getImg = async (id, key) => setImg(id, await blobData(await getImgBlob(key)), key);
async function syncBack() {
  if (typeof pubBack !== 'undefined' && pubBack) return; // 管理者がまだ公開していない裏面は残す
  if (!CBACK) {
    if (IMG['@back']) delImg('@back');
  } else if (IMGK['@back'] !== CBACK) await getImg('@back', CBACK).catch(() => {});
  applyBack();
}
async function syncImgs() {
  if (imgBusy) return;
  imgBusy = true;
  try {
    await syncBack();
    const need = DB.filter(c => c.imgKey && IMGK[c.id] !== c.imgKey);
    /* マスタで画像が外れたカードは、端末の画像も消す（管理者がまだ公開していない画像は残す） */
    for (const c of DB) if (!c.imgKey && IMGK[c.id]) delImg(c.id);
    if (!need.length) return;
    let done = 0,
      lastDraw = Date.now();
    await by4(need, async c => {
      let go = true;
      try {
        await getImg(c.id, c.imgKey);
      } catch (e) {
        go = e?.code !== 'offline';
      }
      done++;
      setMS('busy', `カード画像を準備中 ${done}/${need.length}`);
      if (Date.now() - lastDraw > 2500) {
        lastDraw = Date.now();
        imgRedraw();
      }
      return go;
    });
    setMS('synced');
    imgRedraw();
  } finally {
    imgBusy = false;
  }
}
function imgRedraw() {
  if (view === 'game') renderGame();
  else rerender();
}
/* ほかの画面（同じアプリの別のタブ）でデッキ・対戦記録が保存されたら、この画面にも取り込む */
window.addEventListener('storage', e => {
  if (e.key === skey('vbsim.decks')) {
    const keep = new Set(deckGone);
    DECKS = loadDecks().filter(d => !keep.has(d.id));
  } else if (e.key === skey('vbsim.recs')) RECS = loadRecs().filter(r => !recGone.has(r.id));
  else return;
  rerender();
});
/* アプリに戻ってきたとき・ときどき、マスタの版を確かめる */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && appStarted && navigator.onLine) initMaster();
});
window.addEventListener('online', () => appStarted && initMaster());
