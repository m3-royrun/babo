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
      '<option value="">すべての所属</option>' +
      affList()
        .filter(a => DB.some(c => affsOf(c).includes(a)))
        .sort((a, b) => a.localeCompare(b, 'ja'))
        .map(a => `<option>${esc(a)}</option>`)
        .join('');
    $('#cla').value = v;
  }
  const w = wordsOf($('#clq').value),
    t = $('#clt').value,
    af = $('#cla').value,
    so = $('#cls').value;
  const list = DB.filter(c => {
    if (t && c.type !== t) return false;
    if (af && !affsOf(c).includes(af)) return false;
    return textHit(c, w);
  });
  sortCards(list, so);
  $('#clcnt').textContent = `${list.length}枚`;
  const g = $('#clgrid');
  g.style.setProperty('--cols', clCols);
  g.innerHTML =
    list
      .slice(0, clMax)
      .map(
        c =>
          `<div class="ct"><button class="cti${IMG[c.id] ? ' pic' : ''}" data-cl="${esc(c.id)}" style="${imgCss(c.id)}" aria-label="${esc(c.name)}">${IMG[c.id] ? '' : `<b>${esc(c.name)}</b><span>${esc(c.type === 'event' ? 'イベント' : stStr(c))}</span>`}</button>${clCols >= 4 ? '' : `<div class="ctl">${esc(c.name)}<span class="mute">${esc(c.no)}${c.rar ? ' ' + esc(c.rar) : ''}</span></div>`}</div>`,
      )
      .join('') +
      (list.length > clMax
        ? `<button class="w100 span-all" id="clmore">もっと見る（残り${list.length - clMax}枚）</button>`
        : '') || '<p class="mute span-all">条件に合うカードがありません。</p>';
  $('#clcols').innerHTML = colSelHTML(clCols);
}
let clT;
['#clq', '#clt', '#cla', '#cls'].forEach(s =>
  $(s).addEventListener(s === '#clq' ? 'input' : 'change', () => {
    clMax = 80;
    clearTimeout(clT);
    clT = setTimeout(renderCardList, 150);
  }),
);
$('#clgrid').addEventListener('click', e => {
  if (e.target.id === 'clmore') {
    clMax += 120;
    return renderCardList();
  }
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
