/* ホームの共通部品（ユーザー用のホームと管理者用ホーム） */
/* 共用ファイル（ダイアログ・表示名）が使う名前 */
let G = null,
  toastT;
function toast(m) {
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
function showDlg(D) {
  if (!D.open) D.showModal();
  D.tabIndex = -1;
  D.focus({ preventScroll: true });
}
function backupOffer() {}
