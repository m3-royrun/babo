/* にじるーむ — cutin.js：対戦中の大きな表示（虹の帯のカットイン）
 *   turn … 「○○のターン」 ／ battle … 「バトル」とパワーの比べ ／ color … カラーコールの結果（めくれた色。成功ならにじエリアの枚数）
 * 「演出の速さ」に合わせる（演出なしなら出さない）。押す操作のじゃまはしない */
const CUT_MS = { turn: 850, battle: 1000, color: 1250 };
function cutin(k, d) {
  const e = cutBand(k, X => {
    const txt = {
      turn: () => `<span class="ct2">ターン${X.round}</span><b>${esc(X.names[d.p])}の番</b>`,
      battle: () => `<b>バトル</b><span class="ct2">${d.a} <small>対</small> ${d.b}</span>`,
      color: () => `<i class="ccard">${COLN[d.c]}</i><div><b>${d.ok ? '成功！' : 'はずれ'}</b><span class="ct2">${d.ok ? `にじエリア ${d.n}/7` : '表のまま残ります'}</span></div>`,
    }[k]();
    return `<div class="cband"><div class="ctxt">${txt}</div></div>`;
  }, k === 'color' ? (d.ok ? ' ok' : ' ng') : '');
  if (k === 'color') e?.style.setProperty('--cc', COLH[d.c]);
}
