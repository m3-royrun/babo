/* 全部のカードゲームで共用（ユーザー用だけ）— 16p-own.js
 * 持っている枚数：カードの詳細の「−／＋」で入れて、カードリストの絵の角に「所持○」と出す（「所持枚数」のボタン #clown で隠せる）。番号＋レアリティ（id）ごとに数える
 *   ・端末に残す。デッキや対戦記録といっしょにアカウントへ自動で保存（packAll・mergeIn）
 *   ・端末どうしは、カードごとに新しいほうを残す
 *   ・デッキ画面では、「所持枚数」のボタン（#down）で、見せる・見せないを切り替える（カードの札 tag と、詳細の −／＋。この端末に覚える） */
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
  const any = () => Object.values(O).some(v => v[0]); // 1枚でも登録しているか
  /* カードリストの札。まだ1枚も登録していない人には出さない。0枚はうすい色 */
  let listOn = store.get('listOwn', true) !== false;
  const badge = id => { if (!listOn || !any()) return ''; const n = num(id); return `<span class="ownt own${n ? ' ok' : ''}" aria-label="${n}枚持っている">所持${n}</span>`; };
  const total = () => { let k = 0, n = 0; for (const c of DB) { const x = num(c.id); if (x) { k++; n += x; } } return n ? `・持っている ${k}種類 ${n}枚` : ''; };
  /* 詳細の中：同じ番号のほかのレアリティも持っていれば、合計も出す */
  const same = c => (c.no && CFG.game !== 'autorica' ? DB.filter(x => x.no === c.no) : [c]).reduce((t, x) => t + num(x.id), 0);
  const inner = (c, sm) => { const n = num(c.id), t = same(c); return `<span class="ownl">持っている枚数${t > n ? `<small>同じ番号で合計 ${t}枚</small>` : ''}</span><button type="button" data-own="-1" aria-label="1枚へらす"${n ? '' : ' disabled'}>−</button><b aria-live="polite">${n}<small>枚</small></b><button type="button" data-own="1"${sm ? '' : ' class="pri"'} aria-label="1枚ふやす"${n < MAX ? '' : ' disabled'}>＋</button>`; };
  let deckOn = store.get('deckOwn', true) !== false; // デッキ画面で見せるか
  const row = (c, sm) => (c && card(c.id) && view !== 'game' && (view !== 'decks' || deckOn) ? `<div class="ownr${sm ? ' sm' : ''}" data-id="${esc(c.id)}">${inner(c, sm)}</div>` : '');
  function add(id, d) {
    const n = Math.max(0, Math.min(MAX, num(id) + d)); if (n === num(id) || !okId(id)) return;
    O[id] = [n, Math.max(Date.now(), (O[id]?.[1] || 0) + 1)]; store.set(KEY, O); if (typeof saveSoon === 'function') saveSoon();
    /* 後ろのカードリストは、そのカードの数字だけ描きかえる（見ていた場所が動かないように） */
    if (view === 'clist') { if (num(id) === d && !Object.entries(O).some(([k, v]) => k !== id && v[0])) renderCardList(); /* はじめの1枚：ほかのカードの「所持0」も出す */ for (const b of document.querySelectorAll('#clgrid [data-cl]')) if (b.dataset.cl === id) { b.querySelector('.own')?.remove(); b.insertAdjacentHTML('beforeend', badge(id)); } count(); }
    if (view === 'decks') renderDecksKeep();
  }
  /* デッキ画面のカードの札（use … デッキに入れている枚数。足りなければ橙、足りていれば緑。min … 数字だけ）。まだ1枚も登録していない人には出さない */
  const tag = (c, use = 0, min = false) => { if (!deckOn || !any()) return ''; const n = num(c.id); if (!n && !use) return ''; return `<span class="ownt${use ? (n < use ? ' ng' : ' ok') : ''}" aria-label="${n}枚持っている">${min ? '' : '所持'}${n}</span>`; };
  const drawSw = () => { const b = $('#down'); if (b) { b.setAttribute('aria-pressed', deckOn); b.classList.toggle('on', deckOn); } };
  $('#down')?.addEventListener('click', () => { deckOn = !deckOn; store.set('deckOwn', deckOn); drawSw(); renderDecksKeep(); toast(deckOn ? '持っている枚数を表示します' : '持っている枚数を隠しました'); });
  drawSw();
  /* カードリストの「所持枚数」のボタン（#clown） */
  const listSw = () => { const b = $('#clown'); if (b) { b.setAttribute('aria-pressed', listOn); b.classList.toggle('on', listOn); } };
  $('#clown')?.addEventListener('click', () => { listOn = !listOn; store.set('listOwn', listOn); listSw(); renderCardList(); toast(!listOn ? '持っている枚数を隠しました' : any() ? '持っている枚数を表示します' : 'カードを押すと、持っている枚数を入れられます'); });
  listSw();
  let base = ''; // 「○種類」の後ろに、持っている数を足す
  const count = t => { if (t !== undefined) base = t; const el = $('#clcnt'); if (el) el.textContent = base + total(); };
  document.addEventListener('click', e => { const b = e.target.closest('[data-own]'), r = b?.closest('.ownr'), c = r && card(r.dataset.id); if (!c) return; add(c.id, +b.dataset.own); r.innerHTML = inner(c, r.classList.contains('sm')); r.querySelector(`[data-own="${b.dataset.own}"]`)?.focus(); });
  return { num, badge, row, tag, count, merge, pack: () => O, reset() { O = {}; store.set(KEY, null); } };
})();
