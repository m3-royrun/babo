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
/* ひらがな・カタカナ、全角・半角のちがいを気にせず探す */
const normK = s => String(s).normalize('NFKC').toLowerCase().replace(/[ぁ-ん]/g, c => String.fromCharCode(c.charCodeAt(0) + 96));
function makeFilter(key, onChange) {
  const zero = () => ({ q: '', s: {}, p0: '', p1: '', so: 'no', d: 1 });
  let F = { ...zero(), ...store.get('flt.' + key, {}) }, T, open = false;
  if (!FSORT[F.so]) F.so = 'no';
  const on = (k, v) => (F.s[k] || []).includes(v), cnt = () => Object.values(F.s).filter(a => a.length).length + (F.p0 || F.p1 ? 1 : 0);
  const chg = () => { store.set('flt.' + key, F); onChange(); };
  function draw(el) {
    const pows = uniqOf(c => [c.pow]).sort((a, b) => a - b).filter(n => n % 1000 === 0), rows = FROWS.map(([k, l, , o]) => [k, l, o()]).filter(r => r[2].length > 1 || r[0] === 'set' && r[2].length);
    const sig = JSON.stringify([rows, pows]);
    if (el.dataset.sig !== sig) { // 選べる項目が変わったときだけ作り直す（入力中のキーボードが閉じないように）
      el.dataset.sig = sig;
      const ps = (id, l) => `<select data-fp="${id}" aria-label="パワー${l}"><option value="">${l}なし</option>${pows.map(n => `<option value="${n}">${n}${l}</option>`).join('')}</select>`;
      el.innerHTML = `<input type="search" data-fq maxlength="60" placeholder="フリーワード（名前・よみ・効果・番号）" autocomplete="off">
<div class="fsort"><label>並べ替え<select data-fs>${Object.entries(FSORT).map(([k, [l]]) => `<option value="${k}">${l}</option>`).join('')}</select></label><button type="button" data-fd></button></div>
<details><summary>絞り込み <span class="fn"></span></summary>${rows.map(([k, l, o]) => `<div class="frow" role="group" aria-label="${l}"><span>${l}</span><div>${o.map(([v, t]) => `<button type="button" class="fchip${k === 'c' ? ' hc-' + v : ''}" data-fk="${k}" data-fv="${esc(v)}">${esc(t)}</button>`).join('')}</div></div>`).join('')}<div class="frow"><span>パワー</span><div class="fpw">${ps('p0', '以上')}<b>〜</b>${ps('p1', '以下')}</div></div><button type="button" class="ng w100" data-fc>条件をクリア</button></details><div class="fnow"></div>`;
      el.querySelector('details').open = open;
      el.querySelector('details').ontoggle = e => (open = e.target.open);
      el.querySelector('[data-fq]').oninput = e => { F.q = e.target.value; clearTimeout(T); T = setTimeout(chg, 180); };
      el.querySelector('[data-fs]').onchange = e => { F.so = e.target.value; F.d = ['pow', 'rar'].includes(F.so) ? -1 : 1; chg(); };
      el.querySelectorAll('[data-fp]').forEach(s => (s.onchange = () => { F[s.dataset.fp] = s.value; chg(); }));
      el.onclick = e => {
        const b = e.target.closest('button'); if (!b) return; const D = b.dataset;
        if ('fd' in D) F.d *= -1; else if ('fc' in D) F = { ...zero(), so: F.so, d: F.d };
        else if (D.fk) { const a = F.s[D.fk] || []; F.s[D.fk] = a.includes(D.fv) ? a.filter(x => x !== D.fv) : [...a, D.fv]; } else return;
        chg();
      };
    }
    const q = el.querySelector('[data-fq]'); if (document.activeElement !== q) q.value = F.q;
    el.querySelector('[data-fs]').value = F.so; el.querySelector('[data-fd]').textContent = F.d > 0 ? '昇順 ▲' : '降順 ▼';
    el.querySelectorAll('[data-fp]').forEach(s => (s.value = F[s.dataset.fp]));
    el.querySelectorAll('[data-fk]').forEach(b => { const o = on(b.dataset.fk, b.dataset.fv); b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); });
    const n = cnt(); el.querySelector('.fn').textContent = n ? n + '件' : '';
    // いま選んでいる条件（閉じていてもわかるように。押すと外れる）
    el.querySelector('.fnow').innerHTML = rows.flatMap(([k, l, o]) => o.filter(([v]) => on(k, v)).map(([v, t]) => `<button type="button" class="fchip on" data-fk="${k}" data-fv="${esc(v)}" aria-label="${esc(t)}を外す">${k === 'cost' ? 'コスト' : k === 'b' ? 'ブースト' : ''}${esc(t)} ×</button>`)).join('');
  }
  function apply(list) {
    const w = normK(F.q).split(/\s+/).filter(Boolean), act = FROWS.filter(([k]) => F.s[k]?.length), f = FSORT[F.so][1];
    return list.filter(c => act.every(([k, , g]) => g(c).some(v => F.s[k].includes(v))) && (!F.p0 || c.pow >= +F.p0) && (!F.p1 || c.pow <= +F.p1) && (!w.length || (h => w.every(t => h.includes(t)))((c._h ??= normK([c.name, c.no, c.pos, c.aff, c.rar, c.grade, c.text].join(' '))))))
      .sort((a, b) => f(a, b) * F.d || byNo(a, b));
  }
  return { draw, apply };
}
