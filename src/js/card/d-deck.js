/* デッキを組むカードゲームの共通部分 — d-deck.js：デッキ画面のうち、ホロビート・にじななで同じ決まり
 * 画面の本体は shared/05b-deck-common.js（バボカと共用）。ゲームごとの決まり（deckCheck・canAdd）と言葉（DG）・画像の色（DIMG）は、各ゲームの deck.js */
const DECK_N = DG.n || 50, SAME_N = 4; // DG.n … デッキの枚数が50枚でないゲームだけ
let deckCardSort = store.get('vbsim.deckCardSort', 'cost');
/* デッキの枚数とは別に数えるカード（にじななのチャンネル。DG.side = { n 呼び名, is(カード), skip 絞り込みで出さない項目 }）は、絞り込みも別にする */
const reDeck = () => { poolMax = 60; renderDecksKeep(); };
const deckF = makeFilter('deck', reDeck, (k, v) => !!DG.side && k === 'k' && v === DG.side.k), sideF = DG.side && makeFilter('deckside', reDeck, k => DG.side.skip.includes(k));
const madeAt = d => d.made || (/^d\d{13}$/.test(d.id) ? +d.id.slice(1) : 0);
/* 条件に合うカードの枚数の合計 */
const sumBy = (d, f) => Object.entries(d.cards).reduce((t, [i, n]) => { const c = card(i); return t + (c && f(c) ? n : 0); }, 0);
/* コスト（レベル）ごとの枚数 */
function curveHTML(d) {
  const v = Array.from({ length: 10 }, (_, i) => sumBy(d, c => !DG.noCurve(c) && Math.min(9, Math.max(0, c.cost - DG.from)) === i)), m = Math.max(1, ...v), at = i => i + DG.from;
  return `<div class="curve" role="img" aria-label="${DG.cost}ごとの枚数：${v.map((n, i) => `${DG.cost}${at(i)}が${n}枚`).join('、')}">${v.map((n, i) => `<div><b>${n || ''}</b><i style="height:${(n / m) * 38}px"></i><span>${at(i)}</span></div>`).join('')}</div>`;
}
/* 05b-deck-common.js に渡す値。DG … 各ゲームの deck.js の値（cost・from コストの呼び名と始まり／noCurve グラフに入れないカード／byCol・colName 色の並べ方／keyPt・stat・chips（中身の上に出す内わけ。stat と同じなら書かない）／list 探す画面に出すカード／found 件数の文／side デッキと別に出すカード。なければ書かない） */
const DV = {
  keyPt: DG.keyPt, chips: DG.chips, stat: DG.stat, curve: curveHTML,
  sorts: { cost: [DG.cost + '順', cs => cs.sort(cardOrd)], no: DSORT.no, name: DSORT.name, pow: ['パワーが高い順', cs => sortCards(cs, 'pow')], color: [DG.colName, cs => cs.sort(DG.byCol)], count: DSORT.count },
  /* short … 効果の文を出さない（デッキの中身の、チャンネルの欄。効果は絵を押すと出る） */
  row: (c, d, short) => `<div class="nm">${esc(c.name)}</div><div class="mute fs13">${esc(subLine(c))}</div>${c.text && !short ? `<div class="mute fs13">${esc(c.text.replace(/\n/g, '／'))}</div>` : ''}`,
  st: c => stStr(c),
  tile: c => [rcVar(c), ''],
  side: DG.side,
  pool(k, side) {
    const f = side ? sideF : deckF;
    f.draw($('#dfw'));
    const list = f.apply(DG.list(k).filter(c => !DG.side || DG.side.is(c) === !!side));
    return [list, DG.found(k, list.length, side)];
  },
};
