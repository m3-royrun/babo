/* ほろるーむ — deck.js：デッキの決まり（50枚・同じ名前は4枚まで）と、デッキ画面の言葉・色
 * 画面の本体は card/d-deck.js、デッキ画像は shared/05c-deck-image.js、一覧・保存は shared/05b-deck-common.js、絞り込みは filter.js */
function deckCheck(d) {
  let n = 0, e = 0, miss = 0;
  const nm = {}, col = {};
  for (const [id, k] of Object.entries(d.cards)) {
    const c = card(id);
    if (!c) { miss += k; continue; }
    n += k;
    nm[c.name] = (nm[c.name] || 0) + k;
    col[c.c] = (col[c.c] || 0) + k;
    if (c.type === 'event') e += k;
  }
  const errs = [];
  if (n !== DECK_N) errs.push(`${DECK_N}枚ちょうどが必要（現在${n}枚）`);
  for (const [k, v] of Object.entries(nm)) if (v > SAME_N) errs.push(`《${k}》は${SAME_N}枚まで（現在${v}枚）`);
  if (miss) errs.push(`未登録カード${miss}枚`);
  return { n, e, c: n - e, col, errs };
}
/* 1枚ふやせるか（同じ名前は番号がちがっても合わせて4枚まで） */
function canAdd(d, id) {
  const c = card(id);
  if (!c) return false;
  const k = sumBy(d, x => x.name === c.name);
  if (k >= SAME_N) toast(`同じ名前のカードは${SAME_N}枚までです`);
  return k < SAME_N;
}
/* デッキ画面（card/d-deck.js）に渡す、このゲームだけの値 */
const DV = {
  cost: 'コスト', from: 1, colName: '色順', noCurve: () => false,
  byCol: (a, b) => 'RGB'.indexOf(a.c) - 'RGB'.indexOf(b.c) || a.cost - b.cost || byNo(a, b),
  keyPt: (c, n) => n * 10 + (c.type === 'char' ? c.cost : 0),
  chips: k => `<span class="rchip out">ホロビト ${k.c}</span><span class="rchip out">ワザ ${k.e}</span>${Object.entries(k.col).map(([c, n]) => `<span class="rchip hc-${c}">${COLN[c]} ${n}</span>`).join('')}`,
  stat: k => `<span>ホロビト ${k.c}</span><span>ワザ ${k.e}</span>`,
  pool: () => DB, found: (k, n) => `${n}件`,
};
const rcVar = c => `--rc:var(--${c.c})`; // カードの枠の色
/* デッキ画像（描くのは shared/05c-deck-image.js） */
const DCOL = { R: '#cc2f2b', G: '#1b7a48', B: '#1d5fb0' };
const DIMG = {
  main: '#d8527f', rgb: '216,82,127', gold: '#ffd9a0', bg: '#1a1127', line: '#ffb0c0', font: "'Zen Kaku Gothic New', 'Hiragino Sans', sans-serif",
  stats: k => [[k.c, 'HOLOBITO'], [k.e, 'WAZA']], segs: (d, k) => Object.keys(k.col).filter(c => k.col[c]).map(c => [k.col[c], DCOL[c], COLN[c]]),
  cols: c => [DCOL[c.c]], sub: c => stStr(c),
};
