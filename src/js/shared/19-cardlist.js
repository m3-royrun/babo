/* バボカ!!BREAK 対戦シミュレーター — 19-cardlist.js
 * カードリストのうち、バボカだけの部分：絞り込みと並べ方（画面の本体は 19b-cardlist-common.js）
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

const CLV = {
  cls: () => '',
  sub: c => (c.type === 'event' ? 'イベント' : stStr(c)),
  list() {
    /* 所属の選択肢（初回だけ作る） */
    if ($('#cla').options.length < 2) {
      const v = $('#cla').value;
      $('#cla').innerHTML = '<option value="">すべての所属</option>' + affOptions();
      $('#cla').value = v;
    }
    const w = wordsOf($('#clq').value),
      t = $('#clt').value,
      af = $('#cla').value,
      ow = $('#clo')?.value || ''; /* 持っている・持っていない（16p-own.js） */
    const list = DB.filter(c => {
      if (ow && (Own.num(c.id) ? '1' : '0') !== ow) return false;
      if (t && c.type !== t) return false;
      if (af && !affsOf(c).includes(af)) return false;
      return textHit(c, w);
    });
    sortCards(list, $('#cls').value);
    return list;
  },
};
let clT;
['#clq', '#clt', '#cla', '#cls', '#clo'].forEach(s =>
  $(s)?.addEventListener(s === '#clq' ? 'input' : 'change', () => {
    clMax = 80;
    clearTimeout(clT);
    clT = setTimeout(renderCardList, 150);
  }),
);
