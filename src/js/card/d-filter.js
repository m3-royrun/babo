/* デッキを組むカードゲームの共通部分 — d-filter.js：絞り込みと並べ替えの画面。項目（FROWS・FSORT など）は各ゲームの filter.js */
/* ひらがな・カタカナ、全角・半角のちがいを気にせず探す */
const normK = s => String(s).normalize('NFKC').toLowerCase().replace(/[ぁ-ん]/g, c => String.fromCharCode(c.charCodeAt(0) + 96));
/* いまのカードにある値（重なりなし）／いちばん高いレアリティの順番 */
const uniqOf = f => [...new Set(DB.flatMap(f))], rarN = c => Math.max(-1, ...c.rars.map(r => RARS.indexOf(r)));
/* どのゲームにもある項目 */
FROWS.push(
  ['rar', 'レアリティ', c => c.rars, () => RARS.filter(r => DB.some(c => c.rars.includes(r))).map(r => [r, r])],
  ['set', '収録', c => c.set, () => uniqOf(c => c.set).sort().map(s => [s, s])],
);
if (CFG.app !== 'admin') FROWS.push(['own', '持っているカード', c => [Own.num(c.id) ? '1' : '0'], () => [['1', '持っている'], ['0', '持っていない']]]); // 16p-own.js
/* 絞り込みの項目は、見出しを押すと開くアコーディオン。はじめは全部閉じていて、開いた項目は端末が覚える（どの絞り込みでも共通） */
/* skip(項目, 値) … 出さない（きかない）条件。同じ場所に2つの絞り込みを入れかえて出せる（デッキのチャンネルと、それ以外） */
function makeFilter(key, onChange, skip = () => false) {
  const zero = () => ({ q: '', s: {}, p0: '', p1: '', so: 'no', d: 1 });
  let F = { ...zero(), ...store.get('flt.' + key, {}) }, T, open = false;
  if (!FSORT[F.so]) F.so = 'no';
  const now = k => (F.s[k] || []).filter(v => !skip(k, v)), on = (k, v) => now(k).includes(v), cnt = () => Object.keys(F.s).filter(k => now(k).length).length + (F.p0 || F.p1 ? 1 : 0);
  const shown = k => store.get('flt.open', {})?.[k] === true;
  const chg = () => { store.set('flt.' + key, F); onChange(); };
  function draw(el) {
    const pows = uniqOf(c => [c.pow]).sort((a, b) => a - b).filter(n => n % (typeof FSTEP === 'number' ? FSTEP : 1000) === 0), rows = FROWS.map(([k, l, , o]) => [k, l, o().filter(([v]) => !skip(k, v))]).filter(r => r[2].length > 1 || r[0] === 'set' && r[2].length);
    const sig = JSON.stringify([key, rows, pows]);
    if (el.dataset.sig !== sig) { // 選べる項目が変わったときだけ作り直す（入力中のキーボードが閉じないように）
      el.dataset.sig = sig;
      const ps = (id, l) => `<select data-fp="${id}" aria-label="パワー${l}"><option value="">${l}なし</option>${pows.map(n => `<option value="${n}">${n}${l}</option>`).join('')}</select>`;
      el.innerHTML = `<input type="search" data-fq maxlength="60" placeholder="フリーワード（名前・よみ・効果・番号）" autocomplete="off">
<div class="fsort"><label>並べ替え<select data-fs>${Object.entries(FSORT).map(([k, [l]]) => `<option value="${k}">${l}</option>`).join('')}</select></label><button type="button" data-fd></button></div>
<details><summary>絞り込み <span class="fn"></span></summary>${rows.map(([k, l, o]) => `<div class="frow" data-fr="${k}"><button type="button" class="fh" data-ft="${k}"><span>${l}</span><b></b></button><div class="fb" role="group" aria-label="${l}">${o.map(([v, t]) => `<button type="button" class="fchip${FCHIP[k] ? ` ${FCHIP[k]}-${v}` : ''}" data-fk="${k}" data-fv="${esc(v)}">${esc(t)}</button>`).join('')}</div></div>`).join('')}<div class="frow" data-fr="pow"><button type="button" class="fh" data-ft="pow"><span>パワー</span><b></b></button><div class="fb fpw">${ps('p0', '以上')}<b>〜</b>${ps('p1', '以下')}</div></div><button type="button" class="ng w100" data-fc>条件をクリア</button></details><div class="fnow"></div>`;
      el.querySelector('details').open = open;
      el.querySelector('details').ontoggle = e => (open = e.target.open);
      el.querySelector('[data-fq]').oninput = e => { F.q = e.target.value; clearTimeout(T); T = setTimeout(chg, 180); };
      el.querySelector('[data-fs]').onchange = e => { F.so = e.target.value; F.d = FDESC.includes(F.so) ? -1 : 1; chg(); };
      el.querySelectorAll('[data-fp]').forEach(s => (s.onchange = () => { F[s.dataset.fp] = s.value; chg(); }));
      el.onclick = e => {
        const b = e.target.closest('button'); if (!b) return; const D = b.dataset;
        if (D.ft) { store.set('flt.open', { ...store.get('flt.open', {}), [D.ft]: !shown(D.ft) }); return draw(el); }
        if ('fd' in D) F.d *= -1; else if ('fc' in D) F = { ...zero(), so: F.so, d: F.d };
        else if (D.fk) { const a = F.s[D.fk] || []; F.s[D.fk] = a.includes(D.fv) ? a.filter(x => x !== D.fv) : [...a, D.fv]; } else return;
        chg();
      };
    }
    const q = el.querySelector('[data-fq]'); if (document.activeElement !== q) q.value = F.q;
    el.querySelector('[data-fs]').value = F.so; el.querySelector('[data-fd]').textContent = F.d > 0 ? '昇順 ▲' : '降順 ▼';
    el.querySelectorAll('[data-fp]').forEach(s => (s.value = F[s.dataset.fp]));
    el.querySelectorAll('[data-fk]').forEach(b => { const o = on(b.dataset.fk, b.dataset.fv); b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); });
    // 閉じていても、いま選んでいるものを見出しの右に出す
    el.querySelectorAll('[data-ft]').forEach(b => {
      const k = b.dataset.ft, v = shown(k), t = k === 'pow' ? (F.p0 || F.p1 ? `${F.p0}〜${F.p1}` : '') : (rows.find(r => r[0] === k)?.[2] || []).filter(([x]) => on(k, x)).map(x => x[1]).join('、');
      b.setAttribute('aria-expanded', v); b.lastChild.textContent = t; b.nextElementSibling.hidden = !v;
    });
    const n = cnt(); el.querySelector('.fn').textContent = n ? n + '件' : '';
    // いま選んでいる条件（閉じていてもわかるように。押すと外れる）
    el.querySelector('.fnow').innerHTML = rows.flatMap(([k, l, o]) => o.filter(([v]) => on(k, v)).map(([v, t]) => `<button type="button" class="fchip on" data-fk="${k}" data-fv="${esc(v)}" aria-label="${esc(t)}を外す">${FPRE[k] || ''}${esc(t)} ×</button>`)).join('');
  }
  function apply(list) {
    const w = normK(F.q).split(/\s+/).filter(Boolean), act = FROWS.filter(([k]) => now(k).length), f = FSORT[F.so][1];
    return list.filter(c => act.every(([k, , g]) => g(c).some(v => on(k, v))) && (!F.p0 || c.pow >= +F.p0) && (!F.p1 || c.pow <= +F.p1) && (!w.length || (h => w.every(t => h.includes(t)))((c._h ??= normK([c.name, c.no, c.pos, c.aff, c.rar, c.grade, c.text].join(' '))))))
      .sort((a, b) => f(a, b) * F.d || byNo(a, b));
  }
  return { draw, apply };
}
