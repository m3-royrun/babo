/* デッキを組むカードゲームの共通部分 — d-cardlist.js：カードリスト */
let clCols = store.get('clCols', 4), clMax = 80;
const clF = makeFilter('clist', () => { clMax = 80; renderCardList(); });
const cardTile = (c, attr, cols, extra = '') => `<div class="ct"><button class="cti${IMG[c.id] ? ' pic' : ` hc-${c.c[0]}`}" ${attr}="${esc(c.id)}" style="${imgCss(c.id)}" aria-label="${esc(c.name)}">${IMG[c.id] ? '' : `<b>${esc(c.name)}</b><span>${esc(stStr(c))}</span>`}${extra}</button>${cols >= 4 ? '' : `<div class="ctl">${esc(c.name)}<span class="mute">${esc(c.no)}${c.rar ? ' ' + esc(c.rar) : ''}</span></div>`}</div>`;
function renderCardList() {
  clF.draw($('#clf'));
  const list = clF.apply(DB), g = $('#clgrid');
  typeof Own === 'undefined' ? ($('#clcnt').textContent = `${list.length}種類`) : Own.count(`${list.length}種類`); setCols(g, clCols);
  endless(g, list, clMax, 120, c => cardTile(c, 'data-cl', clCols, typeof Own === 'undefined' ? '' : Own.badge(c.id)), n => (clMax = n), '<p class="mute span-all">条件に合うカードがありません。</p>');
  $('#clcols').innerHTML = colSelHTML(clCols);
}
$('#clgrid').addEventListener('click', e => { const c = card(e.target.closest('[data-cl]')?.dataset.cl); if (c) cardDlg(c); });
$('#clcols').addEventListener('click', e => { const b = e.target.closest('[data-cols]'); if (b) { clCols = +b.dataset.cols; store.set('clCols', clCols); renderCardList(); } });
