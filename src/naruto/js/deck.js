/* ナルトカード — deck.js：デッキの決まり（リーダー1枚＋RULE.deck 枚・リーダーと同じ色・同じ番号は4枚まで）と、デッキ画面の言葉・色 */
const leadOf = d => Object.keys(d.cards).map(card).find(c => c && c.k === 'L') || null;
function deckCheck(d) {
  let n = 0, miss = 0; const kn = { C: 0, X: 0, S: 0 }, ls = [], errs = [], same = {}, bad = [], ld = leadOf(d);
  for (const [id, k] of Object.entries(d.cards)) {
    const c = card(id); if (!c) { miss += k; continue; } if (c.k === 'L') { for (let i = 0; i < k; i++) ls.push(c); continue; }
    n += k; kn[c.k] += k; if (supOf(c)) kn.S += k; (same[c.no] ??= [c, 0])[1] += k; if (ld && c.c !== ld.c) bad.push(c);
  }
  for (const [c, k] of Object.values(same)) if (k > SAME_N) errs.push(`《${c.name}》${c.no}は${SAME_N}枚まで（現在${k}枚）`);
  if (ls.length !== 1) errs.unshift(ls.length ? `リーダーカードは1枚だけ（現在${ls.length}枚）` : 'リーダーカードを1枚選んでください');
  if (n !== DECK_N) errs.push(`${DECK_N}枚ちょうどが必要（現在${n}枚）`);
  if (bad.length) errs.push(`リーダー（${COLN[ld.c]}）と色がちがうカード：${bad.slice(0, 4).map(c => `《${c.name}》${c.no}`).join('、')}${bad.length > 4 ? ' ほか' : ''}`);
  if (miss) errs.push(`未登録カード${miss}枚`);
  return { n, ld, kn, c: kn.C, e: kn.X, errs };
}
function canAdd(d, id) {
  const c = card(id), ld = leadOf(d); if (!c) return false;
  if (c.k === 'L') { if (d.cards[id]) return false; for (const k of Object.keys(d.cards)) if (card(k)?.k === 'L') delete d.cards[k]; return true; }
  if (sumBy(d, x => x.no === c.no) >= SAME_N) { toast(`同じ番号のカードは${SAME_N}枚までです`); return false; }
  if (ld && c.c !== ld.c) { toast(`リーダー（${COLN[ld.c]}）と色がちがいます`); return false; } return true;
}
/* デッキ画面（card/d-deck.js）に渡す、このゲームだけの値 */
const DG = {
  n: RULE.deck, side: { n: 'リーダー', k: 'L', is: c => c.k === 'L', skip: ['k', 'cost', 'kw'] },
  cost: 'チャクラ', from: 0, colName: '種類順', noCurve: c => c.k === 'L', byCol: (a, b) => cardOrd(a, b),
  keyPt: (c, n) => (c.k === 'L' ? 999 : n * 10 + c.pow), stat: k => `<span>キャラ ${k.kn.C}</span><span>EX ${k.kn.X}</span><span>サポートあり ${k.kn.S}</span>`,
  list: k => DB.filter(c => c.k === 'L' || !k.ld || c.c === k.ld.c),
  found: (k, n, side) => (side ? `リーダー ${n}件` : k.ld ? `このリーダーで使えるカード ${n}件` : `${n}件（先にリーダーを選ぶと、使えるカードだけになります）`),
};
const rcVar = c => `--rc:${COLH[c.c]}`;
/* デッキ画像（描くのは shared/05c-deck-image.js） */
const DIMG = {
  main: '#f0701c', rgb: '240,112,28', gold: '#ffd9a0', bg: '#191a1f', line: '#f0a05a', font: "'Zen Kaku Gothic New', 'Hiragino Sans', sans-serif",
  stats: k => [[k.kn.C, 'CHARACTER'], [k.kn.X, 'EX'], [k.kn.S, 'SUPPORT']], side: c => COLN[c.c], sideCol: c => COLH[c.c], cols: c => [COLH[c.c]], sub: c => stStr(c),
};
