/* まべるーむ — fx.js：演出の絵（アメコミ）。ギザギザの吹き出し・網点・コマ割り・効果音の文字
 * しくみは shared/16k-fx.js、見た目は marvel.css の「演出」、いつ出すかは cutin.js
 * boomFx(文, 大きさ) … 帯の右上に、吹き出しだけを出す */
const boomFx = (() => {
  const { rnd, any, layer, spray, rain, pos, dim, scr } = Fx.kit, INK = '#111116', YEL = '#ffd60a', RED = '#e8232d', BLU = '#1f7ae0', HIT = ['POW!', 'BAM!', 'ZAP!', 'WHAM!'];
  /* ギザギザの形。r1・r2 … 外と内の半径 */
  const jag = (n, r1, r2) => Array.from({ length: n * 2 }, (_, i) => { const a = i / n * Math.PI, r = i % 2 ? r2 * rnd(.92, 1.06) : r1 * rnd(.8, 1.12); return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`; }).join(' ');
  /* 吹き出し。w … 幅／t0 … 出る時（全体の長さのうちの割合） */
  const boom = (p, w, t, { c = YEL, o = RED, rot = -8, t0 = 0 } = {}) => {
    const s = Math.min(54, 205 / Math.max(3, [...t].length)), out = jag(13, 100, 66);
    return `<svg class="cboom" style="${pos(p)};--w:${Math.round(w)}px;--r:${rot}deg;--t:${t0}" viewBox="-120 -120 240 240"><polygon points="${out}" fill="${INK}" transform="translate(7 8)"/><polygon points="${out}" fill="${o}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/><polygon points="${jag(13, 76, 54)}" fill="${c}"/><text font-size="${s}" text-anchor="middle" dominant-baseline="central" transform="skewX(-8)">${esc(t)}</text></svg>`;
  };
  /* もくもくの煙 */
  const puff = (p, w) => `<svg class="cpuff" style="${pos(p)};--w:${Math.round(w)}px" viewBox="-120 -120 240 240"><g fill="#fff" stroke="${INK}" stroke-width="7">${Array.from({ length: 9 }, (_, i) => `<circle cx="${(Math.cos(i * .7) * 58).toFixed(0)}" cy="${(Math.sin(i * .7) * 50).toFixed(0)}" r="${rnd(26, 40).toFixed(0)}"/>`).join('')}</g><circle r="62" fill="#fff"/></svg>`;
  const cap = (t, w, flip) => `<div class="ccap${flip ? ' flip' : ''}"><b>${esc(t)}</b>${w ? `<span>${esc(w)}</span>` : ''}</div>`;
  const cols = c => [c, YEL, RED, '#ffffff'], big = () => Math.min(innerWidth, innerHeight), side = p => (p.x > innerWidth / 2 ? 8 : -8);
  Fx.set({
    look: {
      words: ['WIN!', 'LOSE', 'DRAW'],
      /* かけら：黒いふちの星と、丸 */
      shape(cx, { s, c }) {
        cx.fillStyle = c; cx.strokeStyle = INK; cx.lineWidth = 2; cx.beginPath();
        if (s < 7) cx.arc(0, 0, s * .6, 0, 7); else { for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, r = i % 2 ? s * .5 : s * 1.2; cx.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } cx.closePath(); }
        cx.fill(); cx.stroke();
      },
      land(ms, p, c, word) { layer('cland', ms, boom(p, p.w * 2.1, word || any(HIT), { o: c, rot: side(p) })); spray(p, cols(c), 12, .6); },
      burst(ms, p, c, n) { layer('cland', ms, puff(p, p.w * 2.2) + boom({ x: p.x, y: p.y - p.h * .2 }, p.w * 2.4, 'BOOM!', { c: '#ff9d1f', o: RED, rot: side(p), t0: .08 })); spray(p, cols(c), n, .9); },
      /* 上下（色ちがい）の2コマに分かれて、真ん中でぶつかる */
      clash(ms, a, b, p, q, mid) {
        const up = p.y < q.y ? a : b, lo = up === a ? b : a;
        layer('cclash', ms, dim([p, q]) + boom({ x: mid.x > innerWidth / 2 ? mid.x - big() * .2 : mid.x + big() * .2, y: mid.y }, big() * .72, 'KRAK!', { rot: 9, t0: .32 }), { up: up.c, lo: lo.c, m: (mid.y / innerHeight * 100).toFixed(1) + '%' });
        spray(mid, cols(a.c), 44, 1.1, ms * .36);
      },
      show(ms, o) {
        const W = innerWidth, H = innerHeight; spray({ x: W / 2, y: H * .42 }, cols(o.c), 30, 1.1, ms * .14);
        return layer('fxshow cshow', ms, `<i class="fxdim all"></i><i class="crad"></i><div class="cpan">${scr(o)}${cap(o.name, o.label, o.flip)}</div>${boom({ x: W / 2 + Math.min(W * .34, 260), y: Math.max(H * .24, H / 2 - Math.min(W * .34, 240)) }, Math.min(W * .46, H * .5, 280), any(HIT), { rot: 12, t0: .16 })}`, { c: o.c });
      },
      /* コマがすべって、次のページへ */
      wipe: ms => layer('cwipe', ms, [RED, YEL, BLU].map((c, i) => `<i style="--c:${c};--i:${i}"></i>`).join('')),
      end(me, sub) {
        const W = innerWidth, H = innerHeight, p = { x: W / 2, y: H * .46 };
        if (me === false) { layer('fxend cend lose', 2000, `<i class="fxdim all"></i>${boom(p, Math.min(W * 1.02, H * .9), 'DEFEAT…', { c: '#b9c4d6', o: '#4a5b78' })}${cap(sub)}`); return rain(['#8fa0bb', '#5b6b86'], 30, 1.2); }
        layer('fxend cend', 3800, `<i class="crad"></i>${boom(p, Math.min(W * 1.12, H * .95), me ? 'VICTORY!' : 'WINNER!', { rot: -9, t0: .05 })}${cap(sub)}`, { c: RED }); rain([RED, YEL, BLU, '#ffffff'], 120, 2.2);
      },
    },
  });
  return (t, w) => Fx.act([], 1150, ms => { const p = { x: innerWidth * .74, y: Math.max(innerHeight * .24, innerHeight / 2 - 150) }; layer('cland', ms, boom(p, Math.min(w, innerHeight * .46), t, { rot: 10 })); spray(p, cols(YEL), 34, 1); });
})();
