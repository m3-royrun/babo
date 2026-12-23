/* まべるーむ — filter.js：カードの絞り込みと並べ替え（「カード」タブと、デッキの「カードを探す」で共通）
 *   ・各項目はいくつでも選べる（同じ項目の中は「どれか」、ちがう項目どうしは「すべて」に合うもの）
 *   ・フリーワードは、英語の文・日本語訳のどちらでも探せる */
const TY = { trig: '誘発（TRIG）', auto: '常時（AUTO）', acti: '起動（ACTI）', cacti: '対抗起動（COUNTER·ACTI）', none: '効果なし' };
const tyOf = c => (c._ty ??= !c.text ? ['none'] : Object.keys(TY).filter(k => ({ trig: /TRIG ?【|誘発【/, auto: /AUTO ?【|常時【/, acti: /(^|[^·])ACTI ?【|(^|[^抗])起動【/, cacti: /COUNTER ?· ?ACTI|対抗起動【/ })[k]?.test(c.text)));
const kwOf = c => (c._kw ??= Object.keys(KWN).filter(k => parseFx(c.fx).some(f => f.a === k && f.ty === 'kw')));
const RARS = ['C', 'R', 'SR', 'GR', 'UR', 'MR', 'SEC', 'PR', 'ER', 'CR', 'TR', 'HR'];
const uniqOf = f => [...new Set(DB.flatMap(f))];
const FROWS = [
  ['c', '色', c => [...c.c], () => Object.entries(COLN).filter(([k]) => DB.some(c => c.c.includes(k)))],
  ['cost', 'レベル', c => [String(c.cost)], () => uniqOf(c => [c.cost]).sort((a, b) => a - b).map(n => [String(n), String(n)])],
  ['rg', 'レンジ', c => [String(c.rg)], () => uniqOf(c => [c.rg]).sort((a, b) => a - b).map(n => [String(n), String(n)])],
  ['ty', '効果', tyOf, () => Object.entries(TY).filter(([k]) => DB.some(c => tyOf(c).includes(k)))],
  ['kw', '能力', kwOf, () => Object.entries(KWN).filter(([k]) => DB.some(c => kwOf(c).includes(k)))],
  ['tg', '特徴', c => c.tags, () => uniqOf(c => c.tags).sort((a, b) => a.localeCompare(b)).map(t => [t, t])],
  ['rar', 'レアリティ', c => c.rars, () => RARS.filter(r => DB.some(c => c.rars.includes(r))).map(r => [r, r])],
  ['set', '収録', c => c.set, () => uniqOf(c => c.set).sort().map(s => [s, s])],
];
const rarN = c => Math.max(-1, ...c.rars.map(r => RARS.indexOf(r)));
const FSORT = {
  no: ['番号', byNo], name: ['名前', (a, b) => a.pos.localeCompare(b.pos)], cost: ['レベル', (a, b) => a.cost - b.cost], pow: ['パワー', (a, b) => a.pow - b.pow], rg: ['レンジ', (a, b) => a.rg - b.rg],
  c: ['色', (a, b) => COLS.indexOf(a.c[0]) - COLS.indexOf(b.c[0])], rar: ['レアリティ', (a, b) => rarN(a) - rarN(b)],
};
const FCHIP = { c: 'hc' }, FDESC = ['pow', 'rar', 'rg'], FPRE = { cost: 'Lv', rg: 'レンジ' };
