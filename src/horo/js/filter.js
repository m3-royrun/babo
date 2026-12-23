/* ほろるーむ — filter.js：カードの絞り込みと並べ替え（「カード」タブと、デッキの「カードを探す」で共通）
 *   ・各項目はいくつでも選べる（同じ項目の中は「どれか」、ちがう項目どうしは「すべて」に合うもの）
 *   ・並べ替えは項目を選び、昇順・降順を切りかえる */
const KW = { DD: 'ダブルダメージ', TD: 'トリプルダメージ', BAR: 'バリア', IND: '破壊されない', ena: 'エナ詠み', race: '共鳴', DBL: 'ダブルオーバービート', draw: 'カードを引く', P: 'パワーアップ' };
const kwOf = c => (c._kw ??= Object.keys(KW).filter(k => parseFx(c.fx).some(f => f.a === k || (k === 'ena' && f.conds.some(x => x[0] === 'ena')) || (k === 'race' && f.conds.some(x => x[0] === 'race')))));
const RARS = ['C', 'UC', 'R', 'SR', 'DR', 'SEC'];
const uniqOf = f => [...new Set(DB.flatMap(f))];
const FROWS = [
  ['c', '色', c => [c.c], () => Object.entries(COLN)],
  ['k', '種類', c => [c.k], () => Object.entries(KIND)],
  ['cost', 'コスト', c => [String(c.cost)], () => uniqOf(c => [c.cost]).sort((a, b) => a - b).map(n => [String(n), String(n)])],
  ['b', 'ブースト', c => [String(c.b)], () => [['1', 'あり'], ['0', 'なし']]],
  ['tr', 'トリガー', c => [c.tr || '-'], () => [...Object.entries(TRN), ...(DB.some(c => !c.tr) ? [['-', 'なし']] : [])]],
  ['kw', '能力', kwOf, () => Object.entries(KW).filter(([k]) => DB.some(c => kwOf(c).includes(k)))],
  ['r', '種族', c => [c.r], () => Object.keys(RACES).filter(r => DB.some(c => c.r === r)).map(r => [r, raceN(r)])],
  ['rar', 'レアリティ', c => c.rars, () => RARS.filter(r => DB.some(c => c.rars.includes(r))).map(r => [r, r])],
  ['set', '収録', c => c.set, () => uniqOf(c => c.set).sort().map(s => [s, s])],
];
const rarN = c => Math.max(-1, ...c.rars.map(r => RARS.indexOf(r)));
const FSORT = {
  no: ['番号', byNo], name: ['名前', (a, b) => (a.pos || a.name).localeCompare(b.pos || b.name, 'ja')], cost: ['コスト', (a, b) => a.cost - b.cost], pow: ['パワー', (a, b) => a.pow - b.pow],
  c: ['色', (a, b) => 'RGB'.indexOf(a.c) - 'RGB'.indexOf(b.c)], k: ['種類', byKind], r: ['種族', (a, b) => (a.r === '') - (b.r === '') || a.aff.localeCompare(b.aff, 'ja')],
  tr: ['トリガー', (a, b) => 'EODL'.indexOf(a.tr) - 'EODL'.indexOf(b.tr)], b: ['ブースト', (a, b) => b.b - a.b], rar: ['レアリティ', (a, b) => rarN(a) - rarN(b)], set: ['収録', (a, b) => (a.set[0] || 'ん').localeCompare(b.set[0] || 'ん', 'ja')],
};
/* 共通の画面（card/d-filter.js）に渡す値：目印の色のクラス・大きい順から始める並べ替え・選んだ条件の頭につける言葉 */
const FCHIP = { c: 'hc' }, FDESC = ['pow', 'rar'], FPRE = { cost: 'コスト', b: 'ブースト' };
