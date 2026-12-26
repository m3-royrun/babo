/* ほろるーむ — cutin.js：対戦中の大きな表示（和風のカットイン）。ばぼるーむの「LOST！」にあたる
 *   battle … 「第一ライン バトル」（墨の帯・朱印「戦」）。バトルが起きるラインだけ
 *   enadraw … 「エナドロー」と、2人が引いた枚数（和紙の帯・朱印「引」）。全部のバトルが終わった時
 *   overbeat … 「オーバービート」（紅の帯・朱印「重」）。ダブルの時は上に「ダブル」
 *   trigger … 「○○トリガー」（藍の帯）。使った時だけ（使わず手札に加えた時は、相手に知らせないので出さない）
 *   lasttr … 「ラストオーバートリガー」（金の帯＋光と火花）。無料でオーバービートした時だけ（手札に加えただけの時は出さない）。少しだけ派手に。長くしない
 *   result … バトルの結果（2枚を照らして光線がぶつかる） ／ place … 召喚（コスト5以上は絵を大きく映す） ／ hit … ハートへのダメージ ／ down・destroy … ホロビトのダウン・破壊
 * 光の演出は shared/16k-fx.js の Fx。長さが決まっている演出は、その長さを返す。「演出の速さ」に合わせる（演出なしなら出さない）。押す操作のじゃまはしない */
const CUT_MS = { battle: 1300, enadraw: 2300, overbeat: 850, trigger: 900, lasttr: 1300, result: 900, place: 350, hit: 550, down: 250, destroy: 350 };
const HCOL = { R: '#ff4d5e', G: '#39c26b', B: '#3f8cff' }, GOLD = '#ffd46b';
Fx.set({ pal: ['#ff5f9e', '#ffb3d1', GOLD, '#ffffff', '#9a6bff'] });
const hzEl = p => $(`#game .bd.p${p} .hz`);
const CUTFX = {
  battle(d) { for (const p of [0, 1]) Fx.land(lineEl(p, d.l), FXP[p]); },
  result(d, X) {
    const s = p => ({ el: lineEl(p, d.l), c: FXP[p], t: X.P[p].line[d.l] ? String(X.pw(p, d.l)) : 'なし', win: d.w === null ? null : d.w === p });
    return Fx.clash({ a: s(0), b: s(1) });
  },
  place(d, X) {
    const c = X.P[d.p].line[d.l] && X.d(X.top(d.p, d.l)); if (!c) return 0;
    return placeFx(d, c, HCOL[c.c] || GOLD, 5, `コスト${c.cost}　パワー${X.pw(d.p, d.l)}`);
  },
  overbeat(d) { Fx.burst(lineEl(d.p, d.l), '#ff4d5e'); },
  trigger(d) { Fx.burst(hzEl(d.p), '#9fd8ff'); },
  lasttr() { Fx.wipe(); },
  hit: d => Fx.burst(hzEl(d.p), '#ff3b6b', 44),
  down: d => Fx.burst(lineEl(d.p, d.l), '#aab4c8', 14),
  destroy: (d, X) => Fx.burst(lineEl(d.p, d.l), HCOL[X.P[d.p].grave.length && X.d(X.P[d.p].grave.at(-1)).c] || GOLD),
};
/* 筆で横に引いたような帯の形。はしをかすれさせる（毎回同じ形） */
const brushPath = (() => {
  let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, up = [], dn = [];
  for (let x = 14; x <= 386; x += 6) { up.push(`${x},${(9 + r() * 2.4 - Math.sin(x / 60) * 3).toFixed(1)}`); dn.unshift(`${x},${(91 - r() * 3 + Math.sin(x / 45) * 3).toFixed(1)}`); }
  const side = (x, d) => Array.from({ length: 27 }, (_, i) => `${(x + d * (i % 2 ? 1 + r() * 11 : -r() * 9)).toFixed(1)},${(12 + i * 2.9).toFixed(1)}`);
  const line = Array.from({ length: 7 }, () => { const y = 18 + r() * 64, a = 20 + r() * 210; return `M${a.toFixed(0)} ${y.toFixed(1)}h${(50 + r() * 120).toFixed(0)}`; }).join('');
  return { body: 'M' + [...up, ...side(386, 1), ...dn, ...side(14, -1).reverse()].join('L') + 'Z', line };
})();
const cutin = (k, d) => CUTFX[k]?.(d, M.G) || (['result', 'place', 'hit', 'down', 'destroy'].includes(k) ? 0 : cutBand(k, X => {
  const ct = (b, sub, top = '') => `${top && `<span class="ct0">${top}</span>`}<b>${b}</b>${sub && `<span class="ct2">${sub}</span>`}`;
  const [txt, seal] = {
    battle: () => [ct(`第${'一二三四五'[d.l]}ライン`, 'バトル'), '戦'],
    enadraw: () => [`<b>エナドロー</b><div class="cdr">${[0, 1].map(p => `<span>${esc(X.names[p])}</span><i>${d.n[p]}<small>枚</small></i>`).join('')}</div>`, '引'],
    overbeat: () => [ct('オーバービート', '', d.dbl ? 'ダブル' : ''), '重'],
    trigger: () => [ct(TRN[d.tr], 'トリガー'), { E: '出', O: '重', D: '引' }[d.tr]],
    lasttr: () => [ct(TRN.L, 'トリガー'), '極'],
  }[k]();
  const fx = k === 'lasttr' ? `<div class="crays"></div><div class="cspk">${'<i></i>'.repeat(12)}</div>` : '';
  return `${fx}<div class="cband"><svg viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden="true"><path class="cb" d="${brushPath.body}"/><path class="cl" d="${brushPath.line}"/></svg><div class="ctxt">${txt}</div><em aria-hidden="true">${seal}</em></div>`;
}));
