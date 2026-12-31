/* デッキを組むゲーム（ばぼ・ほろ・にじ）で共用 — 19b-cardlist-common.js：カードリスト（上のタブ「カード」）の本体
 * カード画像を列で並べて見る。右下のボタンで 1行に5・4・3・2・1枚を選べる
 * ゲームごとの部分は CLV（ばぼは 19-cardlist.js、ほろ・にじは card/d-cardlist.js）：
 *   list() … 絞り込んで並べたカード ／ cls(c) … 絵がない時の色 ／ sub(c) … 絵がない時の下の文 */

let clCols = store.get('clCols', 4),
  clMax = 80;
/* カード1枚（管理者用のカード一覧でも使う）。attr … 押した時に見る data- の名前 ／ extra … 角に重ねるもの */
const cardTile = (c, attr, cols, extra = '') =>
  `<div class="ct"><button class="cti${IMG[c.id] ? ' pic' : CLV.cls(c)}" ${attr}="${esc(c.id)}" style="${imgCss(c.id)}" aria-label="${esc(c.name)}">${IMG[c.id] ? '' : `<b>${esc(c.name)}</b><span>${esc(CLV.sub(c))}</span>`}${extra}</button>${cols >= 4 ? '' : `<div class="ctl">${esc(c.name)}<span class="mute">${esc(c.no)}${c.rar ? ' ' + esc(c.rar) : ''}</span></div>`}</div>`;
function renderCardList() {
  const list = CLV.list(),
    g = $('#clgrid'),
    own = typeof Own !== 'undefined'; /* 持っている枚数（16p-own.js。ユーザー用だけ） */
  if (own) Own.count(`${list.length}種類`);
  else $('#clcnt').textContent = `${list.length}種類`;
  setCols(g, clCols);
  endless(
    g,
    list,
    clMax,
    120,
    c => cardTile(c, 'data-cl', clCols, own ? Own.badge(c.id) : ''),
    n => (clMax = n),
    '<p class="mute span-all">条件に合うカードがありません。</p>',
  );
  $('#clcols').innerHTML = colSelHTML(clCols);
}
$('#clgrid').addEventListener('click', e => {
  const c = card(e.target.closest('[data-cl]')?.dataset.cl);
  if (c) cardDlg(c);
});
$('#clcols').addEventListener('click', e => {
  const b = e.target.closest('[data-cols]');
  if (!b) return;
  clCols = +b.dataset.cols;
  store.set('clCols', clCols);
  renderCardList();
});
