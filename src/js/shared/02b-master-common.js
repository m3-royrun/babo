/* 4つのカードゲームで共用 — 02b-master-common.js：マスタと画像の受け取りの同じ部分（中身の確かめ・受け取り・状態の表示）
 * 端末への置き方はちがう：バボカは「カードの ID ごと」（02-data.js）、ほかは「画像の中身（sha256）ごと」（card/c-base.js）。前からの端末の控えと、管理者の下書きがそのまま使えるよう、そろえない */

const sha256Hex = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
/* 画像の種類。名前（〜.jpg など）から／種類から拡張子 */
const imgMime = name => ({ png: 'image/png', webp: 'image/webp' })[String(name).split('.').pop()] || 'image/jpeg';
const extOf = t => ({ 'image/png': 'png', 'image/webp': 'webp' })[t] || 'jpg';
/* 置き場の画像を1枚受け取る。名前（64文字の sha256）と中身が合わなければ使わない */
async function getImgBlob(path) {
  const name = path.split('/').pop(),
    buf = await (await SB.download(path)).arrayBuffer();
  if (name.slice(0, 64) !== (await sha256Hex(buf))) throw new Error(`画像の中身が名前と一致しません（${path}）`);
  return new Blob([buf], { type: imgMime(name) });
}
/* list を4つずつ同時に進める。work(x) が false を返したら、残りはやめる */
async function by4(list, work) {
  const q = [...list];
  await Promise.all(
    [0, 1, 2, 3].map(async () => {
      while (q.length) if ((await work(q.shift())) === false) q.length = 0;
    }),
  );
}

/* ---- マスタの状態の表示（画面の上の細い帯と、管理者用の「公開」） ---- */
let MS = 'local' /* local・loading・busy・synced・offline・error・empty */,
  MSG = '';
function setMS(st, msg) {
  MS = st;
  MSG = msg || '';
  const m = $('#mstat'),
    b = $('#mbar');
  if (m && typeof msHTML === 'function') m.innerHTML = msHTML();
  if (b) b.innerHTML = mbarHTML();
}
function mbarHTML() {
  if (MS === 'loading') return '<span class="mute">カード情報を確認中…</span>';
  if (MS === 'busy') return `<span class="mute">${esc(MSG)}</span>`;
  if (MS === 'offline') return '<span class="mute">オフライン（端末に保存したカード情報で動いています）</span>'; /* バボカだけ */
  if (MS === 'error') return `<span class="bad">${esc(MSG || 'カード情報を読み込めませんでした')}</span>`;
  if (MS === 'empty') return '<span class="bad">まだカード情報が公開されていません</span>';
  return '';
}
/* 開いている画面を描き直す */
function rerender() {
  if (view === 'recs') renderRecs();
  if (view === 'cards' && typeof adminRedraw === 'function') adminRedraw();
  if (view === 'decks') renderDecksKeep();
  if (view === 'play') renderSetup();
  if (view === 'clist') renderCardList();
  const m = $('#mstat');
  if (m && typeof msHTML === 'function') m.innerHTML = msHTML();
}
