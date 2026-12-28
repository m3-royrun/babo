/* おとるーむ — cardlist.js：機士・オートリカ一覧（ユーザー用） */
const CLT = [['', 'すべて'], ['M', '機士'], ['K', '煌属性'], ['C', '狂属性'], ['O', '創生・原初']];
let clT0 = '';
const clHit = c => !clT0 || (clT0 === 'O' ? 'XG'.includes(c.e.t) : clT0 === 'M' ? c.e.t === 'M' : c.e.t === 'A' && c.e.at === clT0);
const cardRow = (c, attr) => `<button type="button" class="arow" ${attr}="${esc(c.id)}">${cardH(ENT, { id: c.id }, { tag: 'span' })}<span class="atx"><b>${esc(c.name)}</b>${c.edited ? ' <span class="tag kw">未公開</span>' : ''}<small>${esc([c.no, c.e.t === 'M' ? '難易度' + '✦'.repeat(Math.min(5, c.e.lv || 1)) : TYN[c.e.t]].filter(Boolean).join('・'))}</small>${c.e.t === 'M' ? `<span>前　${esc(c.e.x1 || descFx(c.e.f1) || '確認中')}</span><span>後　${esc(c.e.x2 || descFx(c.e.f2) || '確認中')}</span>` : `<span>${c.e.c1 ? `<i>${c.e.c1}</i>` : ''}${esc(c.e.x1 || descFx(c.e.f1) || '確認中')}</span>${c.e.f2 !== undefined ? `<span>✦${c.e.c2 ? `<i>${c.e.c2}</i>` : ''}${esc(c.e.x2 || descFx(c.e.f2))}</span>` : ''}`}${c.e.ok ? '' : '<em>効果を確認中</em>'}</span></button>`;
function renderCardList() {
  const L = DB.filter(clHit); typeof Own === 'undefined' ? ($('#clcnt').textContent = `${L.length}種類`) : Own.count(`${L.length}種類`);
  $('#clf').innerHTML = CLT.map(([k, t]) => `<button type="button" class="fchip${k === clT0 ? ' on' : ''}" data-clt="${k}">${t}</button>`).join('');
  $('#clgrid').innerHTML = L.map(c => cardRow(c, 'data-cl').replace(/<\/button>$/, (typeof Own === 'undefined' ? '' : Own.badge(c.id)) + '</button>')).join('') || '<p class="mute">カードがありません。</p>';
}
if ($('#v-clist')) $('#v-clist').addEventListener('click', e => { const t = e.target.closest('[data-clt]'), b = e.target.closest('[data-cl]'); if (t) { clT0 = t.dataset.clt; renderCardList(); } else if (b && card(b.dataset.cl)) cardDlg(card(b.dataset.cl)); });
