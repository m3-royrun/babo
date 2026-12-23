/* にじるーむ — filter.js：カードの絞り込みと並べ替え（「カード」タブと、デッキの「カードを探す」で共通）
 *   ・各項目はいくつでも選べる（同じ項目の中は「どれか」、ちがう項目どうしは「すべて」に合うもの）
 *   ・並べ替えは項目を選び、昇順・降順を切りかえる */
const KW = { BLOCK: 'ブロッカー', enter: '登場時', win: 'バトル勝利時', call: 'カラーコール成功時', tate: 'タテになった時', main: '起動メイン', sp: 'SPコール', draw: 'カードを引く', del: 'ライバーをログへ' };
const kwOf = c => (c._kw ??= Object.keys(KW).filter(k => parseFx(c.fx).some(f => f.t === k || f.steps.some(s => s.a === k || (k === 'del' && s.a === 'log' && /(^|\.)o(\.|$)/.test(s.f))))));
const RARS = ['CH', 'C', 'N', 'R', 'SR', 'SDR', 'IO', 'CH★', 'N★', 'R★', 'SR★', 'SDR★', 'IO★', 'CH★★', 'SR★★', 'SDR★★', 'PR', 'PR★'];
const uniqOf = f => [...new Set(DB.flatMap(f))];
const FROWS = [
  ['k', '種類', c => [c.k], () => Object.entries(KINDN)],
  ['c', 'クラス', c => [...c.c], () => Object.entries(CLSN)],
  ['cl', '色', c => (c.cl ? [...c.cl] : ['-']), () => [...Object.entries(COLN), ['-', 'なし']]],
  ['cost', 'レベル', c => (c.k === 'C' ? [] : [String(c.cost)]), () => uniqOf(c => (c.k === 'C' ? [] : [c.cost])).sort((a, b) => a - b).map(n => [String(n), String(n)])],
  ['tg', 'タグ', c => c.tags, () => uniqOf(c => c.tags).sort((a, b) => a.localeCompare(b, 'ja')).map(t => [t, '#' + t])],
  ['kw', '能力', kwOf, () => Object.entries(KW).filter(([k]) => DB.some(c => kwOf(c).includes(k)))],
  ['lim', '限定', c => [c.lim ? '1' : '0'], () => [['1', 'あり'], ['0', 'なし']]],
  ['rar', 'レアリティ', c => c.rars, () => RARS.filter(r => DB.some(c => c.rars.includes(r))).map(r => [r, r])],
  ['set', '収録', c => c.set, () => uniqOf(c => c.set).sort().map(s => [s, s])],
];
const rarN = c => Math.max(-1, ...c.rars.map(r => RARS.indexOf(r)));
const FSORT = {
  no: ['番号', byNo], name: ['名前', (a, b) => (a.pos || a.name).localeCompare(b.pos || b.name, 'ja')], cost: ['レベル', (a, b) => a.cost - b.cost], pow: ['パワー', (a, b) => a.pow - b.pow],
  c: ['クラス', (a, b) => CLS_ALL.indexOf(a.c) - CLS_ALL.indexOf(b.c)], k: ['種類', (a, b) => 'CLES'.indexOf(a.k) - 'CLES'.indexOf(b.k)], cl: ['色の数', (a, b) => a.cl.length - b.cl.length], rar: ['レアリティ', (a, b) => rarN(a) - rarN(b)], set: ['収録', (a, b) => (a.set[0] || 'ん').localeCompare(b.set[0] || 'ん', 'ja')],
};
/* 共通の画面（card/d-filter.js）に渡す値：目印の色のクラス・大きい順から始める並べ替え・選んだ条件の頭につける言葉 */
const FCHIP = { c: 'hc', cl: 'kk' }, FDESC = ['pow', 'rar', 'cl'], FPRE = { cost: 'Lv', lim: '限定' };
