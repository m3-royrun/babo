/* 全部のカードゲームで共用（ユーザー用だけ）— 16p-own.js
 * 持っている枚数：カードの詳細の「−／＋」で入れて、カードリストの絵の角に出す。番号＋レアリティ（id）ごとに数える
 *   ・端末に残す。ほろるーむ・にじるーむ・おとるーむは、デッキや対戦記録といっしょにアカウントへ自動で保存（packAll・mergeIn）。ばぼるーむは「バックアップ」に入る
 *   ・端末どうしは、カードごとに新しいほうを残す */
const Own = (() => {
  const KEY = 'own', MAX = 99, okId = k => typeof k === 'string' && k.length > 0 && k.length <= 80 && k !== '__proto__';
  let O = {}; // { id: [枚数, 変えた時刻] }（0枚にした時も、時刻を残す）
  function merge(o) {
    let n = 0; if (!o || typeof o !== 'object' || Array.isArray(o)) return 0;
    for (const [k, v] of Object.entries(o).slice(0, 20000)) {
      if (!okId(k) || !Array.isArray(v) || !Number.isInteger(v[0]) || v[0] < 0 || v[0] > MAX || !(v[1] > 0)) continue;
      if (!O[k] || v[1] > O[k][1]) { O[k] = [v[0], Math.min(+v[1], Date.now())]; n++; }
    }
    if (n) store.set(KEY, O); return n;
  }
  merge(store.get(KEY, {}));
  const num = id => (Object.hasOwn(O, id) ? O[id][0] : 0);
  const badge = id => { const n = num(id); return n ? `<span class="ctn own" aria-label="${n}枚持っている">${n}</span>` : ''; };
  const total = () => { let k = 0, n = 0; for (const c of DB) { const x = num(c.id); if (x) { k++; n += x; } } return n ? `・持っている ${k}種類 ${n}枚` : ''; };
  /* 詳細の中：同じ番号のほかのレアリティも持っていれば、合計も出す */
  const same = c => (c.no && CFG.game !== 'autorica' ? DB.filter(x => x.no === c.no) : [c]).reduce((t, x) => t + num(x.id), 0);
  const inner = c => { const n = num(c.id), t = same(c); return `<span class="ownl">持っている枚数${t > n ? `<small>同じ番号で合計 ${t}枚</small>` : ''}</span><button type="button" data-own="-1" aria-label="1枚へらす"${n ? '' : ' disabled'}>−</button><b aria-live="polite">${n}<small>枚</small></b><button type="button" data-own="1" class="pri" aria-label="1枚ふやす"${n < MAX ? '' : ' disabled'}>＋</button>`; };
  const row = c => (c && card(c.id) && view !== 'game' ? `<div class="ownr" data-id="${esc(c.id)}">${inner(c)}</div>` : '');
  function add(id, d) {
    const n = Math.max(0, Math.min(MAX, num(id) + d)); if (n === num(id) || !okId(id)) return;
    O[id] = [n, Math.max(Date.now(), (O[id]?.[1] || 0) + 1)]; store.set(KEY, O); if (typeof saveSoon === 'function') saveSoon();
    /* 後ろのカードリストは、そのカードの数字だけ描きかえる（見ていた場所が動かないように） */
    if (view === 'clist') { for (const b of document.querySelectorAll('#clgrid [data-cl]')) if (b.dataset.cl === id) { b.querySelector('.own')?.remove(); b.insertAdjacentHTML('beforeend', badge(id)); } count(); }
  }
  let base = ''; // 「○種類」の後ろに、持っている数を足す
  const count = t => { if (t !== undefined) base = t; const el = $('#clcnt'); if (el) el.textContent = base + total(); };
  document.addEventListener('click', e => { const b = e.target.closest('[data-own]'), r = b?.closest('.ownr'), c = r && card(r.dataset.id); if (!c) return; add(c.id, +b.dataset.own); r.innerHTML = inner(c); r.querySelector(`[data-own="${b.dataset.own}"]`)?.focus(); });
  return { num, badge, row, count, merge, pack: () => O, reset() { O = {}; store.set(KEY, null); } };
})();
