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
<details><summary>絞り込み <span class="fn"></span></summary>${rows.map(([k, l, o]) => `<div class="frow" role="group" aria-label="${l}"><span>${l}</span><div>${o.map(([v, t]) => `<button type="button" class="fchip${k === 'c' ? ' hc-' + v : k === 'cl' ? ' kk-' + v : ''}" data-fk="${k}" data-fv="${esc(v)}">${esc(t)}</button>`).join('')}</div></div>`).join('')}<div class="frow"><span>パワー</span><div class="fpw">${ps('p0', '以上')}<b>〜</b>${ps('p1', '以下')}</div></div><button type="button" class="ng w100" data-fc>条件をクリア</button></details><div class="fnow"></div>`;
      el.querySelector('details').open = open;
      el.querySelector('details').ontoggle = e => (open = e.target.open);
      el.querySelector('[data-fq]').oninput = e => { F.q = e.target.value; clearTimeout(T); T = setTimeout(chg, 180); };
      el.querySelector('[data-fs]').onchange = e => { F.so = e.target.value; F.d = ['pow', 'rar', 'cl'].includes(F.so) ? -1 : 1; chg(); };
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
    el.querySelector('.fnow').innerHTML = rows.flatMap(([k, l, o]) => o.filter(([v]) => on(k, v)).map(([v, t]) => `<button type="button" class="fchip on" data-fk="${k}" data-fv="${esc(v)}" aria-label="${esc(t)}を外す">${k === 'cost' ? 'Lv' : k === 'lim' ? '限定' : ''}${esc(t)} ×</button>`)).join('');
  }
  function apply(list) {
    const w = normK(F.q).split(/\s+/).filter(Boolean), act = FROWS.filter(([k]) => F.s[k]?.length), f = FSORT[F.so][1];
    return list.filter(c => act.every(([k, , g]) => g(c).some(v => F.s[k].includes(v))) && (!F.p0 || c.pow >= +F.p0) && (!F.p1 || c.pow <= +F.p1) && (!w.length || (h => w.every(t => h.includes(t)))((c._h ??= normK([c.name, c.no, c.pos, c.aff, c.rar, c.grade, c.text].join(' '))))))
      .sort((a, b) => f(a, b) * F.d || byNo(a, b));
  }
  return { draw, apply };
}
