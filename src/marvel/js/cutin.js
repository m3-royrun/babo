/* まべるーむ — cutin.js：対戦中の大きな表示（赤い帯のカットイン）
 *   turn … 「○○のターン」 ／ battle … 「バトル」とパワーの比べ ／ point … ラッシュポイント
 * 「演出の速さ」に合わせる（演出なしなら出さない）。押す操作のじゃまはしない */
const CUT_MS = { turn: 850, battle: 1000, point: 1150 };
function cutin(k, d) {
  document.querySelector('.cutin')?.remove();
  const ms = CUT_MS[k] * +OPT.sp, X = M.G; if (!ms || !X || view !== 'game') return;
  const e = document.createElement('div'); e.className = `cutin ${k}${isDuo() && OPT.face && viewer() === 1 ? ' flip' : ''}`; e.style.setProperty('--ms', ms + 'ms'); e.setAttribute('role', 'status');
  e.innerHTML = `<div class="cband"><div class="ctxt">${{
    turn: () => `<span class="ct2">ターン${+X.round}</span><b>${esc(X.names[d.p])}の番</b>`,
    battle: () => `<b>バトル</b><span class="ct2">${+d.a} <small>対</small> ${+d.b}</span>`,
    point: () => `<div><b>ラッシュ +${+d.n}</b><span class="ct2">${esc(X.names[d.p])} ${+d.v}/${WIN_N}</span></div>`,
  }[k]()}</div></div>`;
  document.body.appendChild(e); setTimeout(() => e.remove(), ms + 60);
}
