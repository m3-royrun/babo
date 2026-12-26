/* まべるーむ — cutin.js：対戦中の大きな表示（赤い帯のカットイン）
 *   turn … 「○○のターン」 ／ battle … 「バトル」とパワーの比べ ／ point … ラッシュポイント
 * 「演出の速さ」に合わせる（演出なしなら出さない）。押す操作のじゃまはしない
 *   place … コール（レベル4以上は絵を大きく映す） ／ destroy … リトリートなど。演出の絵は fx.js（しくみは shared/16k-fx.js の Fx）。長さが決まっている演出は、その長さを返す */
const CUT_MS = { turn: 850, battle: 1000, point: 1150, place: 350, destroy: 350 };
const colH = d => COLH[d?.c[0]] || '#e8232d';
const CUTFX = {
  turn() { Fx.wipe(); },
  battle(d, X) {
    const B = X.bt, s = (p, l, v, w) => ({ el: lineEl(p, l), c: ['#1f7ae0', '#e8232d'][p], t: String(v), win: d.a === d.b ? null : w });
    return B && Fx.clash({ a: s(B.p, B.l, d.a, d.a > d.b), b: s(1 - B.p, B.l2, d.b, d.b > d.a) });
  },
  point(d) { boomFx(`+${+d.n}`, 230); },
  /* n … 手札などから新しく出た時だけ付く（場所の移動では、文字を小さく出すだけ） */
  place(d, X) {
    const s = X.P[d.p]?.line[d.l], c = s && !s.set && X.d(s.c); if (!s) return 0;
    return !c || !d.n ? Fx.land(lineEl(d.p, d.l), '#5b6b86', c ? 'ZOOM!' : '???') : placeFx(d, { ...c, n: trN(c.n) }, colH(c), 4, `レベル${c.cost}　パワー${X.pw(d.p, d.l)}`);
  },
  destroy: (d, X) => (X.P[d.p] ? Fx.burst(lineEl(d.p, d.l), '#ff9d1f') : 0),
};
const cutin = (k, d) => CUTFX[k](d, M.G) || (FX_ONLY.includes(k) ? 0 : cutBand(k, X => {
  return `<div class="cband"><div class="ctxt">${{
    turn: () => `<span class="ct2">ターン${+X.round}</span><b>${esc(X.names[d.p])}の番</b>`,
    battle: () => `<b>バトル</b><span class="ct2">${+d.a} <small>対</small> ${+d.b}</span>`,
    point: () => `<div><b>ラッシュ +${+d.n}</b><span class="ct2">${esc(X.names[d.p])} ${+d.v}/${WIN_N}</span></div>`,
  }[k]()}</div></div>`;
}));
