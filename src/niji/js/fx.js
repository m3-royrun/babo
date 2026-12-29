/* にじなな — fx.js：演出の絵（虹とクリスタル）。しくみは shared/16k-fx.js、見た目は niji.css の「演出」、いつ出すかは cutin.js */
/* glowFx（いちばん下）… ライバーの効果で光る */
/* aimFx … ねらいを定めて、当たれば砕ける（カラーコール） */
const aimFx = (() => {
const { layer, spray, rain, pos, dim, cone, slab, scr, any } = Fx.kit;
const NPAL = Object.values(COLH);
/* 左右から広がる虹の帯 */
const ribbons = cols => {
  const y = i => 2 + (i * 58) / cols.length,
    edge = i => [-4, y(i), 16, y(i) + 5, 33 - i, 48 + i * 4, 38 - i * 2.4, 106],
    band = i => {
      const [a, b, c, d, e, f, g, h] = edge(i),
        [A, B, C, D, E, F, H, I] = edge(i + 1);
      return `<path fill="${cols[i]}" d="M${a} ${b}C${c} ${d} ${e} ${f} ${g} ${h}L${H} ${I}C${E} ${F} ${C} ${D} ${A} ${B}Z"/>`;
    },
    g = cols.map((_, i) => band(i)).join('');
  return `<svg class="rib" viewBox="0 0 100 100" preserveAspectRatio="none">${g}</svg><svg class="rib r2" viewBox="0 0 100 100" preserveAspectRatio="none">${g}</svg>`;
};
const rings = p => ({ x: p.x, y: p.y, w: p.w, h: p.h });
Fx.set({
  look: {
    words: ['WIN', 'LOSE', 'DRAW'],
    /* かけら：宝石（半分だけ明るくする） */
    shape(cx, { s, c }) {
      cx.fillStyle = c; cx.beginPath(); cx.moveTo(0, -s); cx.lineTo(s * .55, 0); cx.lineTo(0, s); cx.lineTo(-s * .55, 0); cx.fill();
      cx.fillStyle = '#ffffff8c'; cx.beginPath(); cx.moveTo(0, -s); cx.lineTo(s * .55, 0); cx.lineTo(0, s); cx.fill();
    },
    land(ms, p, c) { layer('fxland', ms, '<i class="pil"></i><i class="ring"></i><i class="ring r2"></i>', { ...rings(p), c }); spray(p, [c, '#ffffff'], 16, .6); },
    burst(ms, p, c, n) { layer('fxland', ms, '<i class="ring"></i><i class="ring r2"></i>', { ...rings(p), c }); spray(p, [c, c, '#ffffff'], n); },
    clash(ms, a, b, p, q, mid) {
      layer('fxclash', ms, `${dim([p, q])}${cone(p, a.c)}${cone(q, b.c)}<i class="beam" style="${pos(mid)};--c:${a.c};--a:-31deg"></i><i class="beam b2" style="${pos(mid)};--c:${b.c};--a:-16deg"></i><i class="hit" style="${pos(mid)}"></i>`);
      spray(mid, [a.c, b.c, '#ffffff'], 46, 1.1, ms * .36);
      const L = a.win === false ? a : b.win === false ? b : null; if (L) spray(L === a ? p : q, [L.c, '#ffffff'], 26, .8, ms * .62); // 負けた側は、最後に砕ける
    },
    show(ms, o) {
      spray({ x: innerWidth / 2, y: innerHeight * .42 }, [o.c, '#ffffff'], 30, 1.1, ms * .12);
      return layer('fxshow', ms, `<i class="fxdim all"></i><i class="lamp"></i><i class="lamp l2"></i>${scr(o)}${slab(o.name, o.label, o.flip)}`, { c: o.c });
    },
    wipe: ms => layer('fxwipe', ms, NPAL.map((c, i) => `<i style="--c:${c};--i:${i};--n:7"></i>`).join('')),
    end(me, sub) {
      if (me === false) { layer('fxend lose', 1700, slab('YOU LOSE', sub)); return rain(['#7d8aa5', '#56617a', '#aab4c8'], 36, 1.2); }
      layer('fxend', 3800, `<i class="glow"></i>${ribbons(NPAL)}${slab(me ? 'YOU WIN!' : 'WINNER!', sub)}`); rain([...NPAL, '#ffffff'], 130, 2.4);
    },
  },
});
return (el, c, ok, ms) => Fx.act([el], ms, (ms, p) => {
  layer(`fxaim ${ok ? 'ok' : 'ng'}`, ms, `${dim([p])}<svg class="ret" viewBox="-50 -50 100 100" style="${pos(p)}"><circle r="34"/><circle r="26"/><path d="M0-48V-20M0 48V20M-48 0H-20M48 0H20"/></svg>`, { c, w: Math.max(p.w, p.h, 34) });
  if (ok) spray(p, [c, c, '#ffffff'], 40, 1, ms * .42);
});
})();
/* glowFx … ライバーの効果：カードのまわりが光って、光がななめに走る。少しだけ、かけらが上がる */
const glowFx = (el, c) => Fx.act([el], 820, (ms, p) => {
  Fx.kit.layer('fxglowc', ms, `<div class="gc" style="${Fx.kit.pos(p)}"><i class="fr"></i><i class="sw"></i></div><i class="ring" style="${Fx.kit.pos(p)}"></i>`, { c, w: p.w, h: p.h });
  Fx.kit.spray(p, [c, c, '#ffffff'], 14, .5, ms * .12);
}) * .56;
