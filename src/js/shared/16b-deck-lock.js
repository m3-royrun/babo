/* バボカ!!BREAK 対戦シミュレーター — 16b-deck-lock.js
 * オンライン対戦：ルームを作る・参加するボタンを押したあと、デッキを固定して「デッキ確定」のカードを出す。ほろるーむと共用
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

const LOCK_SVG =
  '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.6"/><rect x="4" y="10" width="16" height="11" rx="2.5" fill="currentColor"/></svg>';
/* 変えたい時に押すボタンの案内（段階ごと） */
const lockHint = S =>
  S.phase === 'play' ? '対戦が終わるまで変更できません' : `変えたい時は「${S.phase === 'wait' ? 'ルームを閉じる' : 'やめる'}」を押してください`;

/* S：Online の状態（固定しない時は null）。S.deck は、ボタンを押した時のデッキの写し
 * デッキ・名前の欄をカードに入れかえ、対戦モードも選べなくする（ほかのモードから選び直せないように） */
function deckLock(S) {
  const box = $('#sdlock');
  if (!box) return;
  const on = !!S;
  $('#sd0').disabled = $('#sn0').disabled = on;
  $('#sd0').closest('.pside').hidden = on;
  document.querySelectorAll('[name=mode]').forEach(r => (r.disabled = on));
  let h = '';
  if (on) {
    const d = S.deck,
      kc = d && keyCard(d);
    h = `<div class="lkh">${LOCK_SVG}<b>デッキ確定</b></div>${
      d
        ? `<div class="dk"><span class="kc" style="${kc ? imgCss(kc.id) : ''}">${kc && !IMG[kc.id] ? esc(kc.name) : ''}</span><span class="dn">${esc(d.name)}<span class="kn">名前：${esc(S.name || '')}</span></span><span class="dm"><span class="ok">${deckCheck(d).n}/${DECK_N} ✓</span></span></div>`
        : ''
    }<p class="lkn">${lockHint(S)}</p>`;
  }
  /* 確定した瞬間だけ動きをつける（画像の読み込みなどで描き直した時は動かさない） */
  if (box.hidden && on) box.classList.add('pop');
  if (!on) box.classList.remove('pop');
  box.hidden = !on;
  if (box.dataset.h === h) return;
  if (box.dataset.h && on) box.classList.remove('pop');
  box.dataset.h = h;
  box.innerHTML = h;
}
