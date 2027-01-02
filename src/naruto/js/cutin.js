/* ナルトカード — cutin.js：対戦中の大きな表示。turn … 「○○の番」の帯／hit … アタックのダメージ／place … 登場（EXキャラは絵を大きく）／destroy … KO／eff … サポートの発動／glow … 効果の発動
 * 絵は fx.js（しくみは shared/16k-fx.js の Fx）。長さが決まっている演出は、その長さを返す */
const CUT_MS = { turn: 850, hit: 800, place: 350, destroy: 350, eff: 700, glow: 450 };
const colH = d => COLH[d?.c] || '#ffffff';
const CUTFX = {
  turn: () => { Fx.wipe(); },
  hit(d, X) { const q = 1 - d.p, a = { el: lineEl(d.p, d.l), c: FXP[d.p] }; return d.l2 === LD ? slashFx(lineEl(q, LD), colH(X.d(X.P[d.p].lead.c)), '-' + d.n) : Fx.clash({ a: { ...a, t: String(d.n), win: true, w: 'パワー' }, b: { el: lineEl(q, d.l2), c: FXP[q], t: String(Math.max(0, X.hpLeft(q, d.l2))), win: null, w: 'HP' } }); },
  place(d, X) { const s = X.P[d.p].line[d.l], c = s && X.d(s.c); return !c ? 0 : c.k === 'X' && firstBig(c.id) ? showCard(c, colH(c), `EX　${numStr(c)}`) : Fx.land(lineEl(d.p, d.l), colH(c)); },
  eff(d) { const c = gameCard(d.id); toast(d.m); return c ? showCard(c, colH(c), c.sn) : 0; },
  glow(d, X) { toast(d.m); const c = d.l >= 0 && X.top(d.p, d.l); return c ? Fx.burst(lineEl(d.p, d.l), colH(X.d(c)), 18) : 0; },
  destroy: (d, X) => Fx.burst(lineEl(d.p, d.l), colH(X.P[d.p].grave.length && X.d(X.P[d.p].grave.at(-1)))),
};
function cutin(k, d) {
  Snd.se(k, d); const t = CUTFX[k](d, M.G); if (t || FX_ONLY.includes(k)) return t;
  cutBand(k, X => `<div class="cband"><div class="ctxt"><span class="ct2">ターン${X.round}</span><b>${esc(X.names[d.p])}の番</b></div></div>`);
}
