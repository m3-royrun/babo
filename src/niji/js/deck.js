/* にじるーむ — deck.js：デッキの決まり（チャンネル1枚＋50枚・同じ番号は4枚まで・クラスと限定）と、デッキ画面の言葉・色
 * 画面の本体は shared/05b-deck-common.js と card/d-deck.js、デッキ画像は shared/05c-deck-image.js、絞り込みは filter.js */
const chanOf = d => Object.keys(d.cards).map(card).find(c => c && c.k === 'C') || null;
/* そのデッキのチャンネルで使えるカードか（同じクラス・限定） */
const fits = (c, ch) => !ch || c.k === 'C' || (clsHit(c, ch) && limOk(c, ch));
/* n は 50枚のデッキの枚数。チャンネルカード1枚は別に数える */
function deckCheck(d) {
  let n = 0, miss = 0; const kn = { L: 0, E: 0, S: 0 }, cl = Object.fromEntries([...COLS7, '-'].map(c => [c, 0])), errs = [], chs = [], same = {};
  for (const [id, k] of Object.entries(d.cards)) {
    const c = card(id); if (!c) { miss += k; continue; } if (c.k === 'C') { for (let i = 0; i < k; i++) chs.push(c); continue; }
    n += k; kn[c.k] += k; for (const x of c.cl || '-') cl[x] += k; (same[c.no] ??= [c, 0])[1] += k;
  }
  for (const [c, k] of Object.values(same)) if (k > (c.io ? 1 : SAME_N)) errs.push(`《${c.name}》${c.no}は${c.io ? '1枚まで（IRIS ONE）' : SAME_N + '枚まで'}（現在${k}枚）`);
  const ch = chs[0] || null;
  if (chs.length !== 1) errs.unshift(chs.length ? `チャンネルカードは1枚だけ（現在${chs.length}枚）` : 'チャンネルカードを1枚選んでください');
  if (n !== DECK_N) errs.push(`${DECK_N}枚ちょうどが必要（現在${n}枚）`);
  if (ch) { const L = Object.keys(d.cards).map(card).filter(c => c && !fits(c, ch)); if (L.length) errs.push(`このチャンネルでは使えないカード：${L.slice(0, 4).map(c => `《${c.name}》${c.no}（${clsHit(c, ch) ? '限定' : 'クラス'}）`).join('、')}${L.length > 4 ? ' ほか' : ''}`); }
  if (miss) errs.push(`未登録カード${miss}枚`);
  return { n, ch, kn, cl, c: kn.L, e: kn.E + kn.S, errs };
}
/* 1枚ふやせるか（同じ番号はレアリティがちがっても合わせて4枚まで・IRIS ONE は1枚まで）。チャンネルを選ぶと、前のチャンネルと入れかわる */
function canAdd(d, id) {
  const c = card(id); if (!c) return false;
  if (c.k === 'C') { if (d.cards[id]) return false; for (const k of Object.keys(d.cards)) if (card(k)?.k === 'C') delete d.cards[k]; return true; }
  const m = c.io ? 1 : SAME_N, ch = chanOf(d); if (sumBy(d, x => x.no === c.no) >= m) { toast(c.io ? 'IRIS ONE のカードは1枚までです' : `同じ番号のカードは${m}枚までです`); return false; }
  if (!fits(c, ch)) { toast(clsHit(c, ch) ? '限定の条件が、チャンネルと合いません' : `チャンネル（${clsN(ch.c)}）とクラスがちがいます`); return false; } return true;
}
/* それぞれの色が何枚あるか（2色以上のカードは、それぞれの色で数える。チャンネルは入れない） */
const colsH = k => `<span class="dcl" role="group" aria-label="色ごとの枚数">${[...COLS7].map(c => `<span class="${k.cl[c] ? '' : 'z'}"><i style="background:${COLH[c]}"></i>${COLN[c]} <b>${k.cl[c]}</b></span>`).join('')}${k.cl['-'] ? `<span><i></i>なし <b>${k.cl['-']}</b></span>` : ''}</span>`;
/* デッキ画面（card/d-deck.js）に渡す、このゲームだけの値 */
const DG = {
  side: { n: 'チャンネル', k: 'C', is: c => c.k === 'C', skip: ['k', 'cost', 'cl', 'lim'] },
  cost: 'レベル', from: 0, colName: '色が多い順', noCurve: c => c.k === 'C',
  byCol: (a, b) => b.cl.length - a.cl.length || a.cost - b.cost || byNo(a, b),
  keyPt: (c, n) => (c.k === 'C' ? 999 : n * 10 + (c.type === 'char' ? c.cost : 0)),
  chips: k => `${Object.entries(k.kn).map(([t, n]) => `<span class="rchip out">${KINDN[t]} ${n}</span>`).join('')}`,
  stat: k => `<span>${k.ch ? esc(clsN(k.ch.c)) : 'チャンネル未選択'}</span><span>ライバー ${k.kn.L}</span><span>イベント ${k.kn.E}</span><span>ステージ ${k.kn.S}</span>${colsH(k)}`,
  list: k => DB.filter(c => fits(c, k.ch)), // チャンネルを選んだら、そのデッキで使えるカードだけを出す
  found: (k, n, side) => (side ? `チャンネル ${n}件` : k.ch ? `このチャンネルで使えるカード ${n}件` : `${n}件（先にチャンネルを選ぶと、使えるカードだけになります）`),
};
const rcVar = c => `--rc:var(--c${c.c[0]})`; // カードの枠の色（クラス）
/* デッキ画像（描くのは shared/05c-deck-image.js） */
const DCOL = { S: '#c22a7a', L: '#3554b8', C: '#0f93b5', T: '#d9780a' };
const DIMG = {
  main: '#2aa9e0', rgb: '42,169,224', gold: '#ffe58a', bg: '#0f1938', line: '#b9a2ff', font: "'Zen Kaku Gothic New', 'Hiragino Sans', sans-serif",
  stats: k => [[k.kn.L, 'LIVER'], [k.kn.E, 'EVENT'], [k.kn.S, 'STAGE']],
  tally: k => [...COLS7].map(c => [k.cl[c], COLH[c], COLN[c]]),
  side: c => clsN(c.c), sideCol: c => DCOL[c.c[0]],
  cols: c => [...c.c].map(k => DCOL[k]), sub: c => stStr(c),
};
