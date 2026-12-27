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
  fitCard(D);
}
/* カードの詳細を、スクロールなしで画面1枚に収める。
   絵を小さくする → 絵の横と下に文を回りこませる → 文字を少し小さくする、の順に、入るまでためす */
function fitCard(D) {
  const F = D.querySelector('form'),
    ims = F ? [...F.querySelectorAll(':scope > .ci .cimg')] : [];
  F?.classList.toggle('fitc', !!F.querySelector(':scope > .ci'));
  F?.classList.remove('cside', 'csmall');
  const over = () => F.scrollHeight - F.clientHeight,
    shrink = min => {
      ims.forEach(e => (e.style.width = ''));
      for (let i = 0; i < 6 && over() > 0; i++)
        for (const e of ims) {
          const w = e.offsetWidth, h = e.offsetHeight;
          if (h > min) e.style.width = Math.floor((w * Math.max(min, h - over())) / h) + 'px';
        }
      return over() <= 0;
    };
  if (!F?.classList.contains('fitc') || shrink(190)) return;
  if (ims.length) F.classList.add('cside');
  if (shrink(130)) return;
  F.classList.add('csmall');
  shrink(80);
}
addEventListener('resize', () => document.querySelectorAll('dialog[open]').forEach(fitCard));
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
