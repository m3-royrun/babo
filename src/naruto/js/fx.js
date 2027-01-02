/* ナルトカード — fx.js：演出の絵（墨と、うずまく光）。しくみは shared/16k-fx.js、見た目は naruto.css の「演出」、いつ出すかは cutin.js */
const slashFx = (() => {
  const { layer, spray, rain, pos, dim, slab, scr } = Fx.kit, at = p => ({ x: p.x, y: p.y, w: p.w, h: p.h }), PAL = ['#ff7a1a', '#ffd08a', '#ffffff'];
  const swirl = '<svg class="swl" viewBox="-50 -50 100 100"><path d="M0 0c6-8 18 0 12 10S-14 20-18 4-8-26 10-24 36-4 30 18-4 46-26 36"/></svg>';
  Fx.set({
    look: {
      words: ['WIN', 'LOSE', 'DRAW'],
      /* かけら：四つの刃 */
      shape(cx, { s, c }) { cx.fillStyle = c; cx.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, r = i % 2 ? s * 0.28 : s; cx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } cx.fill(); },
      land(ms, p, c) { layer('fxland', ms, `${swirl}<i class="ring"></i>`, { ...at(p), c }); spray(p, [c, '#ffffff'], 16, 0.6); },
      burst(ms, p, c, n) { layer('fxland', ms, '<i class="ring"></i><i class="ring r2"></i>', { ...at(p), c }); spray(p, [c, c, '#ffffff'], n); },
      clash(ms, a, b, p, q, mid) { layer('fxclash', ms, `${dim([p, q])}<i class="cut" style="${pos(mid)};--a:-28deg"></i><i class="cut k2" style="${pos(mid)};--a:24deg"></i>`, { c: a.c }); spray(q, [b.c, '#ffffff'], 34, 1, ms * 0.45); },
      show(ms, o) { spray({ x: innerWidth / 2, y: innerHeight * 0.42 }, [o.c, '#ffffff'], 26, 1, ms * 0.12); return layer('fxshow', ms, `<i class="fxdim all"></i>${swirl}${scr(o)}${slab(o.name, o.label, o.flip)}`, { c: o.c }); },
      wipe: ms => layer('fxwipe', ms, '<i></i><i></i><i></i>'),
      end(me, sub) { if (me === false) { layer('fxend lose', 1700, slab('YOU LOSE', sub)); return rain(['#7d8088', '#55585f'], 30, 1.2); } layer('fxend', 3600, `<i class="fxdim all"></i>${swirl}${slab(me ? 'YOU WIN!' : 'WINNER!', sub)}`, { c: '#ff7a1a' }); rain(PAL, 120, 2.4); },
    },
  });
  /* リーダーへのダメージ：ななめの切りあとと、へったライフ */
  return (el, c, t) => Fx.act([el], 900, (ms, p) => { layer('fxclash', ms, `${dim([p])}<i class="cut" style="${pos(p)};--a:-32deg"></i><b class="dmgn" style="${pos(p)}">${esc(t)}</b>`, { c }); spray(p, [c, '#ffffff'], 36, 1, ms * 0.35); }) * 0.8;
})();
