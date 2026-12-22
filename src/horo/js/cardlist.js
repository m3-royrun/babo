/* ほろるーむ — cardlist.js：カードリスト（上のタブ「カード」）。右下のボタンで1行に5〜1枚を選べる */
let clCols = store.get('clCols', 4), clMax = 80;
const clF = makeFilter('clist', () => { clMax = 80; renderCardList(); });
const cardTile = (c, attr, cols, extra = '') => `<div class="ct"><button class="cti${IMG[c.id] ? ' pic' : ` hc-${c.c}`}" ${attr}="${esc(c.id)}" style="${imgCss(c.id)}" aria-label="${esc(c.name)}">${IMG[c.id] ? '' : `<b>${esc(c.name)}</b><span>${esc(stStr(c))}</span>`}${extra}</button>${cols >= 4 ? '' : `<div class="ctl">${esc(c.name)}<span class="mute">${esc(c.no)}${c.rar ? ' ' + esc(c.rar) : ''}</span></div>`}</div>`;
function renderCardList() {
  clF.draw($('#clf'));
  const list = clF.apply(DB), g = $('#clgrid');
  $('#clcnt').textContent = `${list.length}種類`; setCols(g, clCols);
  g.innerHTML = list.slice(0, clMax).map(c => cardTile(c, 'data-cl', clCols)).join('') + (list.length > clMax ? `<button class="w100 span-all" id="clmore">もっと見る（残り${list.length - clMax}種類）</button>` : '') || '<p class="mute span-all">条件に合うカードがありません。</p>';
  $('#clcols').innerHTML = colSelHTML(clCols);
}
$('#clgrid').addEventListener('click', e => { if (e.target.id === 'clmore') { clMax += 120; return renderCardList(); } const c = card(e.target.closest('[data-cl]')?.dataset.cl); if (c) cardDlg(c); });
$('#clcols').addEventListener('click', e => { const b = e.target.closest('[data-cols]'); if (b) { clCols = +b.dataset.cols; store.set('clCols', clCols); renderCardList(); } });
