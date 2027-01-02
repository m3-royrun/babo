/* ナルトカード — filter.js：カードの絞り込みと並べ替えの項目（画面は card/d-filter.js） */
const KW = { ...Object.fromEntries(Object.entries(TIMING).map(([k, v]) => [k, v.replace('サポート・', '')])), RUSH: '疾走', ko: 'KOする', sum: '登場させる' };
const kwOf = c => (c._kw ??= Object.keys(KW).filter(k => parseFx(c.fx).some(f => f.t === k || f.steps.some(s => s.a === k || (k === 'RUSH' && s.a === 'rush') || (k === 'sum' && /sum/.test(s.a))))));
const RARS = ['L', 'C', 'UC', 'R', 'SR', 'SEC', 'P'], FSTEP = 1; // FSTEP … パワーの選べる刻み
const FROWS = [
  ['k', '種類', c => [c.k], () => Object.entries(KINDN)],
  ['c', '色', c => [c.c], () => Object.entries(COLN).filter(([k]) => DB.some(c => c.c === k))],
  ['cost', 'チャクラ', c => (supOf(c) ? [String(c.cost)] : []), () => uniqOf(c => (supOf(c) ? [c.cost] : [])).sort((a, b) => a - b).map(n => [String(n), String(n)])],
  ['dmg', 'DMG', c => [String(c.dmg)], () => uniqOf(c => [c.dmg]).sort((a, b) => a - b).map(n => [String(n), String(n)])],
  ['kw', '能力', kwOf, () => Object.entries(KW).filter(([k]) => DB.some(c => kwOf(c).includes(k)))],
  ['tg', '特徴', c => c.tags, () => uniqOf(c => c.tags).sort((a, b) => a.localeCompare(b, 'ja')).map(t => [t, t])],
];
const FSORT = {
  no: ['番号', byNo], name: ['名前', (a, b) => (a.pos || a.name).localeCompare(b.pos || b.name, 'ja')], pow: ['パワー', (a, b) => a.pow - b.pow], hp: ['HP', (a, b) => a.hp - b.hp], dmg: ['DMG', (a, b) => a.dmg - b.dmg], cost: ['チャクラ', (a, b) => a.cost - b.cost],
  k: ['種類', (a, b) => 'LXC'.indexOf(a.k) - 'LXC'.indexOf(b.k)], rar: ['レアリティ', (a, b) => rarN(a) - rarN(b)],
};
const FCHIP = { c: 'hc' }, FDESC = ['pow', 'hp', 'dmg', 'rar'], FPRE = { cost: 'チャクラ', dmg: 'DMG' };
