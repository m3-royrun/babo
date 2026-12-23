/* まべるーむ — deck.js：デッキの決まり（50枚ちょうど・色は2色まで・同じ名前は3枚まで。ラッシュポイント9枚は、対戦では自動で用意する）と、デッキ画面の言葉・色
 * 画面の本体は card/d-deck.js、デッキ画像は shared/05c-deck-image.js、一覧・保存は shared/05b-deck-common.js、絞り込みは filter.js */
const NAME_N = 3, COL_N = 2;
const deckCols = d => [...COLS].filter(k => Object.keys(d.cards).some(id => card(id)?.c.includes(k)));
/* そのデッキに入れても2色以内か */
const fits = (c, cols) => new Set([...cols, ...c.c]).size <= COL_N;
function deckCheck(d) {
  let n = 0, miss = 0; const errs = [], names = {}, kn = {};
  for (const [id, k] of Object.entries(d.cards)) { const c = card(id); if (!c) { miss += k; continue; } n += k; names[c.n] = (names[c.n] || 0) + k; for (const x of c.c) kn[x] = (kn[x] || 0) + k; }
  const cols = deckCols(d); if (n !== DECK_N) errs.push(`${DECK_N}枚ちょうどが必要（現在${n}枚）`); if (cols.length > COL_N) errs.push(`色は${COL_N}色まで（現在${cols.map(c => COLN[c]).join('・')}）`);
  for (const [nm, k] of Object.entries(names)) if (k > NAME_N) errs.push(`《${nm}》は${NAME_N}枚まで（現在${k}枚）`); if (miss) errs.push(`未登録カード${miss}枚`);
  return { n, cols, kn, c: n, e: 0, errs };
}
/* 1枚ふやせるか */
function canAdd(d, id) {
  const c = card(id); if (!c) return false; 
  if (sumBy(d, x => x.n === c.n) >= NAME_N) { toast(`同じ名前のカードは${NAME_N}枚までです`); return false; } if (!fits(c, deckCols(d))) { toast(`デッキの色は${COL_N}色までです`); return false; } return true;
}
/* デッキ画面（card/d-deck.js）に渡す、このゲームだけの値 */
const DV = {
  cost: 'レベル', from: 0, colName: '色ごと', noCurve: () => false,
  byCol: (a, b) => COLS.indexOf(a.c[0]) - COLS.indexOf(b.c[0]) || cardOrd(a, b),
  keyPt: (c, n) => n * 10 + c.cost,
  chips: k => k.cols.map(c => `<span class="rchip hc-${c}">${COLN[c]} ${k.kn[c]}</span>`).join(''),
  stat: k => k.cols.map(c => `<span>${COLN[c]} ${k.kn[c]}</span>`).join('') || '<span>色は2色まで</span>',
  pool: k => DB.filter(c => fits(c, k.cols)), // 2色そろったら、そのデッキで使えるカードだけを出す
  found: (k, n) => (k.cols.length >= COL_N ? `この2色で使えるカード ${n}件` : `${n}件`),
};
const rcVar = c => `--rc:var(--c${c.c[0]})`; // カードの枠の色
/* デッキ画像（描くのは shared/05c-deck-image.js） */
const DIMG = {
  main: '#e01b24', rgb: '224,27,36', gold: '#ffe58a', bg: '#1a0a0c', line: '#ffffff', font: "'Zen Kaku Gothic New', 'Hiragino Sans', sans-serif",
  stats: k => k.cols.map(c => [k.kn[c], { R: 'RED', Y: 'YELLOW', B: 'BLUE', G: 'GREEN', P: 'PURPLE', O: 'ORANGE' }[c]]), segs: (d, k) => k.cols.map(c => [k.kn[c], COLH[c], COLN[c]]),
  cols: c => [...c.c].map(k => COLH[k]), sub: c => stStr(c),
};
