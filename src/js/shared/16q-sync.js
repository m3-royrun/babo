/* 4つのカードゲームで共用 — 16q-sync.js：アカウントへの自動保存（いつ・どうやって送るか）
 * サーバーの内容を読む → この端末の内容と合わせる（mergeIn）→ ちがっていれば保存する（packAll）
 * 保存の中身（packAll・mergeIn）・保存してよいか（canSync）は、ばぼ・ほろ・にじは 16r-merge.js、おとるーむは auto/js/base.js */
const strs = (a, n = 12) => (Array.isArray(a) ? a : []).slice(0, n).map(x => String(x).slice(0, 80));
const canon = o => JSON.stringify(o, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v));
/* 裏で中身が変わったとき：対戦中・入力中・ダイアログを開いている間は描き直さない */
function calm() { if (view !== 'game' && !$('#dlg').open && !document.activeElement?.matches('input,textarea,select')) rerender(); }
/* 保存先の関数。ばぼるーむだけ、前からある backups 表（save_backup）を使う */
const SYNC = CFG.game ? { load: CFG.game + '_load', save: CFG.game + '_save', more: {}, mb: 2 } : { load: 'load_backup', save: 'save_backup', more: { p_source: 'app' }, mb: 5 };
/* syOnce … 開いてから1回でもサーバーの内容と合わせたか（それまでは配布デッキを受け取らない。16d-dist.js） */
let syT, syBusy = false, syAgain = false, syOnce = false, SY = { st: 'まだ確認していません', ok: true };
const setSY = (st, ok = true) => { SY = { st, ok }; const e = $('#syst'); if (e) e.textContent = st; document.querySelector('#nav [data-view=set]')?.classList.toggle('warn', !ok); if (view === 'set') renderSettings(); };
function saveSoon() { clearTimeout(syT); syT = setTimeout(sync, 1200); }
async function sync() {
  if (!canSync()) return;
  if (syBusy) { syAgain = true; return; } syBusy = true; setSY('保存中…');
  try {
    const got = await SB.rpc(SYNC.load, {}), own = () => (typeof Own === 'undefined' ? 0 : Own.pack()), before = canon([DECKS, RECS, own()]);
    mergeIn(got); syOnce = true;
    const now = packAll(); if (!got || canon(got) !== canon(now)) await SB.rpc(SYNC.save, { p_data: now, ...SYNC.more });
    store.set('syInit', 1); // この端末で、1回は最後まで合わせた
    setSY(`アカウントに保存ずみ（${fmtDate(Date.now())}）`); if (canon([DECKS, RECS, own()]) !== before) calm();
  } catch (e) {
    if (e?.status === 401) return location.reload();
    if (e?.code === 'offline') { setSY('このあと自動で保存します'); clearTimeout(syT); syT = setTimeout(sync, 15000); }
    else setSY(/too large/.test(e?.message || '') ? `大きすぎて保存できません（${SYNC.mb}MBまで）` : 'アカウントに保存できませんでした。あとでもう一度試します', false);
  }
  syBusy = false; if (syAgain) { syAgain = false; sync(); }
}
