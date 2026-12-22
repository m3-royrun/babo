/* ほろるーむ — cutin.js：対戦中の大きな表示（和風のカットイン）。ばぼるーむの「LOST！」にあたる
 *   battle … 「第一ライン バトル」（墨の帯・朱印「戦」）。バトルが起きるラインだけ
 *   enadraw … 「エナドロー」と、2人が引いた枚数（和紙の帯・朱印「引」）。全部のバトルが終わった時
 *   overbeat … 「オーバービート」（紅の帯・朱印「重」）。ダブルの時は上に「ダブル」
 *   trigger … 「○○トリガー」（藍の帯）。使った時だけ（使わず手札に加えた時は、相手に知らせないので出さない）
 *   lasttr … 「ラストオーバートリガー」（金の帯＋光と火花）。無料でオーバービートした時だけ（手札に加えただけの時は出さない）。少しだけ派手に。長くしない
 * 「演出の速さ」に合わせる（演出なしなら出さない）。押す操作のじゃまはしない */
const CUT_MS = { battle: 1300, enadraw: 2300, overbeat: 850, trigger: 900, lasttr: 1300 };
/* 筆で横に引いたような帯の形。はしをかすれさせる（毎回同じ形） */
const brushPath = (() => {
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, up = [], dn = [];
  for (let x = 14; x <= 386; x += 6) { up.push(`${x},${(9 + r() * 2.4 - Math.sin(x / 60) * 3).toFixed(1)}`); dn.unshift(`${x},${(91 - r() * 3 + Math.sin(x / 45) * 3).toFixed(1)}`); }
  const side = (x, d) => Array.from({ length: 27 }, (_, i) => `${(x + d * (i % 2 ? 1 + r() * 11 : -r() * 9)).toFixed(1)},${(12 + i * 2.9).toFixed(1)}`);
  const line = Array.from({ length: 7 }, () => { const y = 18 + r() * 64, a = 20 + r() * 210; return `M${a.toFixed(0)} ${y.toFixed(1)}h${(50 + r() * 120).toFixed(0)}`; }).join('');
  return { body: 'M' + [...up, ...side(386, 1), ...dn, ...side(14, -1).reverse()].join('L') + 'Z', line };
})();
function cutin(k, d) {
  document.querySelector('.cutin')?.remove();
  const ms = CUT_MS[k] * +OPT.sp, X = M.G; if (!ms || !X || view !== 'game') return;
  const e = document.createElement('div'); e.className = `cutin ${k}${isDuo() && OPT.face && viewer() === 1 ? ' flip' : ''}`; e.style.setProperty('--ms', ms + 'ms'); e.setAttribute('role', 'status');
  const ct = (b, sub, top = '') => `${top && `<span class="ct0">${top}</span>`}<b>${b}</b>${sub && `<span class="ct2">${sub}</span>`}`;
  const [txt, seal] = {
    battle: () => [ct(`第${'一二三四五'[d.l]}ライン`, 'バトル'), '戦'],
    enadraw: () => [`<b>エナドロー</b><div class="cdr">${[0, 1].map(p => `<span>${esc(X.names[p])}</span><i>${d.n[p]}<small>枚</small></i>`).join('')}</div>`, '引'],
    overbeat: () => [ct('オーバービート', '', d.dbl ? 'ダブル' : ''), '重'],
    trigger: () => [ct(TRN[d.tr], 'トリガー'), { E: '出', O: '重', D: '引' }[d.tr]],
    lasttr: () => [ct(TRN.L, 'トリガー'), '極'],
  }[k]();
  const fx = k === 'lasttr' ? `<div class="crays"></div><div class="cspk">${'<i></i>'.repeat(12)}</div>` : '';
  e.innerHTML = `${fx}<div class="cband"><svg viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden="true"><path class="cb" d="${brushPath.body}"/><path class="cl" d="${brushPath.line}"/></svg><div class="ctxt">${txt}</div><em aria-hidden="true">${seal}</em></div>`;
  document.body.appendChild(e); setTimeout(() => e.remove(), ms + 60);
}
