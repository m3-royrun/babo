/* バボカ!!BREAK 対戦シミュレーター — 19-cardlist.js
 * カードリスト（上のタブ「カード」）：カード画像を列で並べて見る。右下のボタンで 1行に5・4・3・2・1枚を選べる
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

let clCols = store.get('vbsim.clCols', 4),
  clMax = 80;
function renderCardList() {
  /* 所属の選択肢（初回だけ作る） */
  if ($('#cla').options.length < 2) {
    const v = $('#cla').value;
    $('#cla').innerHTML =
      '<option value="">すべての所属</option>' + affOptions();
    $('#cla').value = v;
  }
  const w = wordsOf($('#clq').value),
    t = $('#clt').value,
    af = $('#cla').value,
    so = $('#cls').value,
    ow = $('#clo')?.value || ''; /* 持っている・持っていない（16p-own.js） */
  const list = DB.filter(c => {
    if (ow && (Own.num(c.id) ? '1' : '0') !== ow) return false;
    if (t && c.type !== t) return false;
    if (af && !affsOf(c).includes(af)) return false;
    return textHit(c, w);
  });
  sortCards(list, so);
  if (typeof Own === 'undefined') $('#clcnt').textContent = `${list.length}種類`;
  else Own.count(`${list.length}種類`);
  const g = $('#clgrid');
  setCols(g, clCols);
  endless(
    g,
    list,
    clMax,
    120,
    c =>
      `<div class="ct"><button class="cti${IMG[c.id] ? ' pic' : ''}" data-cl="${esc(c.id)}" style="${imgCss(c.id)}" aria-label="${esc(c.name)}">${IMG[c.id] ? '' : `<b>${esc(c.name)}</b><span>${esc(c.type === 'event' ? 'イベント' : stStr(c))}</span>`}${typeof Own === 'undefined' ? '' : Own.badge(c.id)}</button>${clCols >= 4 ? '' : `<div class="ctl">${esc(c.name)}<span class="mute">${esc(c.no)}${c.rar ? ' ' + esc(c.rar) : ''}</span></div>`}</div>`,
    n => (clMax = n),
    '<p class="mute span-all">条件に合うカードがありません。</p>',
  );
  $('#clcols').innerHTML = colSelHTML(clCols);
}
let clT;
['#clq', '#clt', '#cla', '#cls', '#clo'].forEach(s =>
  $(s)?.addEventListener(s === '#clq' ? 'input' : 'change', () => {
    clMax = 80;
    clearTimeout(clT);
    clT = setTimeout(renderCardList, 150);
  }),
);
$('#clgrid').addEventListener('click', e => {
  const b = e.target.closest('[data-cl]');
  const c = b && card(b.dataset.cl);
  if (c) cardDlg(c);
});
$('#clcols').addEventListener('click', e => {
  const b = e.target.closest('[data-cols]');
  if (!b) return;
  clCols = +b.dataset.cols;
  store.set('vbsim.clCols', clCols);
  renderCardList();
});
