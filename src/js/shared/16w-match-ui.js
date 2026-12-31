/* 4つのカードゲームで共用 — 16w-match-ui.js：対戦画面の同じ部分（メニューの下のボタン・画面切り替え・決着と対戦終了の表示・手札を収める） */

/* ---- メニューの下のボタン：閉じる・一時中断・最初から ／ 対戦終了・投了 ---- */
const menuBtns = resign =>
  `<div class="row mrow"><button value="x" class="pri">閉じる</button><button type="button" id="gexit">${matchOn() ? '一時中断' : 'ホームへ戻る'}</button>${redoH()}</div><div class="row mrow">${matchOn() ? '<button type="button" id="gquit">対戦終了</button>' : ''}${resign ? '<button type="button" class="ng" id="gresign">投了</button>' : ''}</div>`;
/* 押した時の動き。redo … 同じデッキで始め直す ／ quit … やめた時の片づけ ／ resign … 投了 ／ left … 画面を離れたあと（なければ省く） */
function menuOn({ redo, quit, resign, left }) {
  const on = (id, f) => {
    if ($(id)) $(id).onclick = f;
  };
  on('#gexit', () => {
    dlg.close();
    show('play');
    left?.();
  });
  on('#gredo', () => redoDlg(redo));
  on('#gquit', () => quitDlg(quit));
  on('#gresign', resign);
  const lg = $('#glog');
  if (lg) lg.scrollTop = lg.scrollHeight;
}

/* ---- 画面の真ん中に出る札（.winov） ---- */
const winBox = (label, inner, turn) => `<div class="winov" role="dialog" aria-label="${label}"><div class="wincard"${turn ? ' style="rotate:180deg"' : ''}>${inner}</div></div>`;
/* 2人対面：操作する人が変わる時の「画面切り替え」（OKを押すまで両方の手札は隠す）。n … 次の人・o … もう1人（名前） ／ turn … 上下逆に出す */
const switchCard = (n, o, turn) =>
  winBox(
    '画面切り替え',
    `<span class="wt">画面切り替え</span><b>${esc(n)} の番です</b><span class="sw">${esc(o)} は画面を見ないでね。<br>${esc(n)} が OK を押すと、手札が表示されます。</span><div class="btns"><button class="hot" data-g="swok">OK</button></div>`,
    turn,
  );
/* 相手が抜けた・通信が戻らなかったなどで終わった時 */
const endedH = () =>
  winBox('対戦終了', `<span class="wt">対戦終了</span><b>${esc(G.online.ended)}</b><div class="btns"><button class="hot" data-g="exit">ホームへ戻る</button><button data-g="seeboard">盤面を見る</button></div>`);
/* 決着。who … 勝った人（'' なら引き分け） ／ sub … 小さく出す結果（esc ずみ） ／ flip … 向かい側の人にも逆向きで出す ／ rec … 「対戦記録に残す」のボタン */
function winCard({ label, who, sub, flip, rec = '' }) {
  const msg = `<span class="wt">試合終了</span><b>${who ? esc(who) + 'の勝利！' : '引き分け'}</b><span class="ws">${sub}</span>${gtMsg()}`;
  return winBox(
    label || esc(who) + 'の勝利',
    `${flip ? `<div class="wflip">${msg}</div>` : ''}${msg}<div class="btns">${againH()}<button data-g="exit"${exitCls()}>${exitN()}</button><button data-g="seeboard">盤面を見る</button>${rec}${canUndo() ? '<button data-g="undo" class="undo">↶ 一手戻る</button>' : ''}</div>`,
  );
}

/* ---- 手札の1行を必ず幅に収める：入りきらない時は、同じ幅ずつ重ねる ---- gap … すき間 ／ pad … 端に残す幅。返り値 … [ずらす幅, 1枚の幅] */
function fitRow(h, gap, pad = 0) {
  const cs = [...h.children];
  if (!cs.length) return null;
  const w = cs[0].offsetWidth,
    n = cs.length,
    step = n > 1 ? Math.min(w + gap, (h.clientWidth - pad - w) / (n - 1)) : 0;
  cs.forEach((c, i) => (c.style.marginLeft = i ? step - w + 'px' : '0'));
  return [step, w, n];
}
