/* デッキを組むカードゲームの共通部分 — d-filter.js：絞り込みと並べ替えの画面。項目（FROWS・FSORT など）は各ゲームの filter.js */
/* ひらがな・カタカナ、全角・半角のちがいを気にせず探す */
const normK = s => String(s).normalize('NFKC').toLowerCase().replace(/[ぁ-ん]/g, c => String.fromCharCode(c.charCodeAt(0) + 96));
/* 絞り込みの項目ごとの表示・非表示（端末に保存。どの絞り込みでも共通）。はじめは、選択肢が多くて縦に長い項目だけ隠しておく */
const FLONG = o => o.length > 8 || o.reduce((n, [, t]) => n + String(t).length, 0) > 40;
function makeFilter(key, onChange) {
  const zero = () => ({ q: '', s: {}, p0: '', p1: '', so: 'no', d: 1 });
  let F = { ...zero(), ...store.get('flt.' + key, {}) }, T, open = false;
  if (!FSORT[F.so]) F.so = 'no';
  const on = (k, v) => (F.s[k] || []).includes(v), cnt = () => Object.values(F.s).filter(a => a.length).length + (F.p0 || F.p1 ? 1 : 0);
  const shown = (k, o) => { const v = store.get('flt.show', {})?.[k]; return typeof v === 'boolean' ? v : !FLONG(o); };
  const chg = () => { store.set('flt.' + key, F); onChange(); };
  function draw(el) {
    const pows = uniqOf(c => [c.pow]).sort((a, b) => a - b).filter(n => n % 1000 === 0), rows = FROWS.map(([k, l, , o]) => [k, l, o()]).filter(r => r[2].length > 1 || r[0] === 'set' && r[2].length);
    const sig = JSON.stringify([rows, pows]);
    if (el.dataset.sig !== sig) { // 選べる項目が変わったときだけ作り直す（入力中のキーボードが閉じないように）
      el.dataset.sig = sig;
      const ps = (id, l) => `<select data-fp="${id}" aria-label="パワー${l}"><option value="">${l}なし</option>${pows.map(n => `<option value="${n}">${n}${l}</option>`).join('')}</select>`;
      el.innerHTML = `<input type="search" data-fq maxlength="60" placeholder="フリーワード（名前・よみ・効果・番号）" autocomplete="off">
<div class="fsort"><label>並べ替え<select data-fs>${Object.entries(FSORT).map(([k, [l]]) => `<option value="${k}">${l}</option>`).join('')}</select></label><button type="button" data-fd></button></div>
<details><summary>絞り込み <span class="fn"></span></summary><div class="ftog" role="group" aria-label="表示する項目"><p class="mute fs13 m0">押した項目だけ、下に選択肢が出ます</p>${[...rows, ['pow', 'パワー', []]].map(([k, l]) => `<button type="button" data-ft="${k}"><span>${l}</span><b></b></button>`).join('')}</div>${rows.map(([k, l, o]) => `<div class="frow" data-fr="${k}" role="group" aria-label="${l}"><span>${l}</span><div>${o.map(([v, t]) => `<button type="button" class="fchip${FCHIP[k] ? ` ${FCHIP[k]}-${v}` : ''}" data-fk="${k}" data-fv="${esc(v)}">${esc(t)}</button>`).join('')}</div></div>`).join('')}<div class="frow" data-fr="pow"><span>パワー</span><div class="fpw">${ps('p0', '以上')}<b>〜</b>${ps('p1', '以下')}</div></div><button type="button" class="ng w100" data-fc>条件をクリア</button></details><div class="fnow"></div>`;
      el.querySelector('details').open = open;
      el.querySelector('details').ontoggle = e => (open = e.target.open);
      el.querySelector('[data-fq]').oninput = e => { F.q = e.target.value; clearTimeout(T); T = setTimeout(chg, 180); };
      el.querySelector('[data-fs]').onchange = e => { F.so = e.target.value; F.d = FDESC.includes(F.so) ? -1 : 1; chg(); };
      el.querySelectorAll('[data-fp]').forEach(s => (s.onchange = () => { F[s.dataset.fp] = s.value; chg(); }));
      el.onclick = e => {
        const b = e.target.closest('button'); if (!b) return; const D = b.dataset;
        if (D.ft) { store.set('flt.show', { ...store.get('flt.show', {}), [D.ft]: b.getAttribute('aria-pressed') !== 'true' }); return draw(el); }
        if ('fd' in D) F.d *= -1; else if ('fc' in D) F = { ...zero(), so: F.so, d: F.d };
        else if (D.fk) { const a = F.s[D.fk] || []; F.s[D.fk] = a.includes(D.fv) ? a.filter(x => x !== D.fv) : [...a, D.fv]; } else return;
        chg();
      };
    }
    const q = el.querySelector('[data-fq]'); if (document.activeElement !== q) q.value = F.q;
    el.querySelector('[data-fs]').value = F.so; el.querySelector('[data-fd]').textContent = F.d > 0 ? '昇順 ▲' : '降順 ▼';
    el.querySelectorAll('[data-fp]').forEach(s => (s.value = F[s.dataset.fp]));
    el.querySelectorAll('[data-fk]').forEach(b => { const o = on(b.dataset.fk, b.dataset.fv); b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); });
    // 項目の表示・非表示。隠していても選んだ条件は効くので、選んだ数を項目名の横に出す
    el.querySelectorAll('[data-ft]').forEach(b => { const k = b.dataset.ft, v = shown(k, rows.find(r => r[0] === k)?.[2] || []), n = k === 'pow' ? +!!(F.p0 || F.p1) : (F.s[k] || []).length; b.setAttribute('aria-pressed', v); b.lastChild.textContent = n || ''; el.querySelector(`[data-fr="${k}"]`).hidden = !v; });
    const n = cnt(); el.querySelector('.fn').textContent = n ? n + '件' : '';
    // いま選んでいる条件（閉じていてもわかるように。押すと外れる）
    el.querySelector('.fnow').innerHTML = rows.flatMap(([k, l, o]) => o.filter(([v]) => on(k, v)).map(([v, t]) => `<button type="button" class="fchip on" data-fk="${k}" data-fv="${esc(v)}" aria-label="${esc(t)}を外す">${FPRE[k] || ''}${esc(t)} ×</button>`)).join('');
  }
  function apply(list) {
    const w = normK(F.q).split(/\s+/).filter(Boolean), act = FROWS.filter(([k]) => F.s[k]?.length), f = FSORT[F.so][1];
    return list.filter(c => act.every(([k, , g]) => g(c).some(v => F.s[k].includes(v))) && (!F.p0 || c.pow >= +F.p0) && (!F.p1 || c.pow <= +F.p1) && (!w.length || (h => w.every(t => h.includes(t)))((c._h ??= normK([c.name, c.no, c.pos, c.aff, c.rar, c.grade, c.text].join(' '))))))
      .sort((a, b) => f(a, b) * F.d || byNo(a, b));
  }
  return { draw, apply };
}
