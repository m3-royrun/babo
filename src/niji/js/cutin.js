/* にじるーむ — cutin.js：対戦中の大きな表示（虹の帯のカットインと、光の演出）
 *   turn … 「○○のターン」 ／ battle … 2枚を照らして光線がぶつかる ／ color … カラーコールの結果（めくれた色。成功ならにじエリアの枚数）
 *   place … 登場（レベル5以上は絵を大きく映す） ／ destroy … ログに置かれた
 * 光の演出は shared/16k-fx.js の Fx。「演出の速さ」に合わせる（演出なしなら出さない）。押す操作のじゃまはしない。長さが決まっている演出は、その長さを返す */
const CUT_MS = { turn: 1000, battle: 1000, color: 1400, place: 350, destroy: 350 };
Fx.set({ pal: Object.values(COLH) });
const colH = d => COLH[d?.cl[0]] || '#ffffff', powN = n => (n > 99999 ? '∞' : String(n));
const CUTFX = {
  turn: () => { Fx.wipe(); },
  battle(d, X) {
    const B = X.bt, s = (p, l, v, w) => ({ el: lineEl(p, l), c: FXP[p], t: powN(v), win: d.a === d.b ? null : w });
    return B && Fx.clash({ a: s(B.p, B.l, d.a, d.a > d.b), b: s(1 - B.p, B.l2, d.b, d.b > d.a) });
  },
  color: d => { Fx.aim($(`#game .bd.p${1 - d.p} ${d.ok ? '.nz' : '.cz'} .k${d.c}`), COLH[d.c], d.ok, CUT_MS.color); },
  place(d, X) {
    const s = X.P[d.p].line[d.l], c = s && X.d(s.c); if (!c) return 0;
    return placeFx(d, c, colH(c), 5, `Lv${c.cost}　パワー${powN(X.pw(d.p, d.l))}`);
  },
  destroy: (d, X) => Fx.burst(lineEl(d.p, d.l), colH(X.P[d.p].grave.length && X.d(X.P[d.p].grave.at(-1)))),
};
function cutin(k, d) {
  const t = CUTFX[k](d, M.G); if (t || k === 'place' || k === 'destroy') return t;
  const e = cutBand(k, X => {
    const txt = {
      turn: () => `<span class="ct2">ターン${X.round}</span><b>${esc(X.names[d.p])}の番</b>`,
      battle: () => `<b>バトル</b><span class="ct2">${powN(d.a)} <small>対</small> ${powN(d.b)}</span>`,
      color: () => `<i class="ccard">${COLN[d.c]}</i><div><b>${d.ok ? '成功！' : 'はずれ'}</b><span class="ct2">${d.ok ? `にじエリア ${d.n}/7` : '表のまま残ります'}</span></div>`,
    }[k]();
    return `<div class="cband"><div class="ctxt">${txt}</div></div>`;
  }, k === 'color' ? (d.ok ? ' ok' : ' ng') : '');
  if (k === 'color') e?.style.setProperty('--cc', COLH[d.c]);
}
