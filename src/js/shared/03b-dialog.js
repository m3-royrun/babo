/* バボカ!!BREAK 対戦シミュレーター — 03b-dialog.js
 * ダイアログ（openDlg・confirmDlg）・短いお知らせ（toast）とパラレル判定。ユーザー用・管理者用の両方で使う */

let FLIPNEXT = false;
const dlg = $('#dlg'),
  dlgf = $('#dlgf');
dlg.addEventListener('cancel', e => {
  if (G && G.picking) e.preventDefault();
});
/* 選択の途中で「盤面を確認」している間は、選択の画面を壊さないよう別のダイアログに出す */
function peekDialog() {
  let d = $('#dlg2');
  if (!d) {
    d = document.createElement('dialog');
    d.id = 'dlg2';
    d.innerHTML = '<form class="dlg" method="dialog"></form>';
    document.body.appendChild(d);
  }
  return d;
}
/* 開いた時は、中のボタンではなくダイアログ自体にフォーカスを置く */
function showDlg(D) {
  if (!D.open) D.showModal();
  D.tabIndex = -1;
  D.focus({ preventScroll: true });
}
/* 短いお知らせ */
let toastT;
function toast(m) {
  if (G?.online?.role === 'host') Online.fwdToast?.(m); /* ばぼるーむ：相手の端末にも出す */
  let t = $('.toast');
  if (!t) {
    t = document.createElement('div');
    t.className = 'toast';
    t.setAttribute('role', 'status');
    document.body.appendChild(t);
  }
  t.textContent = m;
  t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.hidden = true), 2400);
}
function openDlg(html, onSubmit) {
  const D = window.peeking ? peekDialog() : dlg,
    F = D.querySelector('form');
  F.innerHTML = html;
  F.onclick = null;
  D.classList.toggle('flip', !!FLIPNEXT);
  FLIPNEXT = false;
  D.classList.remove('byhand');
  F.onsubmit = ev => {
    const r = onSubmit && onSubmit(ev.submitter?.value);
    if (r === false) ev.preventDefault();
  };
  showDlg(D);
}
function confirmDlg(msg, ok) {
  openDlg(
    `<p>${esc(msg)}</p><div class="row"><button value="ok" class="pri">はい</button><button value="no">いいえ</button></div>`,
    v => {
      if (v === 'ok') ok();
    },
  );
}
function parallelOf(c) {
  return DB.some(x => x !== c && x.id !== c.id && x.no && x.no === c.no);
}
