/* ほろるーむ — fx.js：演出の絵（和風）。墨しぶき・刀の一閃・ふすま・富士山と日の出・桜吹雪・金箔
 * しくみは shared/16k-fx.js、見た目は horo.css の「演出」、いつ出すかは cutin.js
 * overbeatFx(el, dbl) … オーバービート。dbl … ダブルの時は、もう一太刀と金の輪を足す */
const overbeatFx = (() => {
  const { rnd, layer, spray, rain, pos, dim, svg, scr, shake } = Fx.kit, SUMI = '#17121c', SAKURA = ['#ffc2d8', '#ffdce8', '#f58fb4'], KIN = '#e2b84d';
  /* 墨のしみ。r … 大きさ（まわりに飛びちりもつける） */
  const blot = (p, r, c = SUMI, cls = '') => {
    const N = 30, P = Array.from({ length: N }, (_, i) => { const a = i / N * Math.PI * 2, k = r * (i % 3 ? rnd(.72, .92) : rnd(1, 1.7)); return [Math.cos(a) * k, Math.sin(a) * k * .82]; });
    const mid = (a, b) => `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`;
    const d = `M${mid(P[N - 1], P[0])}` + P.map((q, i) => `Q${q[0].toFixed(1)} ${q[1].toFixed(1)} ${mid(q, P[(i + 1) % N])}`).join('');
    const drops = Array.from({ length: 14 }, () => { const a = rnd(0, 6.3), k = r * rnd(1.3, 2.5); return `<circle cx="${(Math.cos(a) * k).toFixed(1)}" cy="${(Math.sin(a) * k * .8).toFixed(1)}" r="${(r * rnd(.03, .13)).toFixed(1)}"/>`; }).join('');
    return `<g transform="translate(${p.x} ${p.y})"><g class="wblot ${cls}" fill="${c}"><path d="${d}Z"/>${drops}</g></g>`;
  };
  /* 刀の軌跡：両はしが細い、弓なりの線 */
  const slash = (p, len, deg, c, t) => `<g transform="translate(${p.x} ${p.y}) rotate(${deg})"><path class="wsla" style="--t:${t};--c:${c}" d="M${-len} 0Q0 ${-len * .16} ${len} 0Q0 ${-len * .16 + 15} ${-len} 0Z"/></g>`;
  /* 筆で描いた円 */
  const enso = (p, r, c) => `<g transform="translate(${p.x} ${p.y}) rotate(-70)" fill="none" stroke="${c}" stroke-linecap="round"><circle class="wenso" pathLength="1" r="${r}" stroke-width="${r * .2}"/><circle class="wenso e2" pathLength="1" r="${r * 1.08}" stroke-width="${r * .06}"/></g>`;
  /* たての掛け軸の文。印 … 右下の朱印 */
  const kake = (t, w, seal, flip) => `<div class="wkake${flip ? ' flip' : ''}"><b>${esc(t)}</b>${w ? `<span>${esc(w)}</span>` : ''}${seal ? `<em>${seal}</em>` : ''}</div>`;
  /* 富士山と、すその波（勝利の時の絵） */
  const FUJI = `<svg class="fuji" viewBox="0 0 200 90" preserveAspectRatio="none" aria-hidden="true"><path d="M-10 92Q58 62 84 14Q100 6 116 14Q142 62 210 92Z" fill="#2c3f73"/><path d="M84 14Q100 6 116 14Q122 28 129 38L119 32L112 44L102 31L92 45L83 32L71 38Q78 28 84 14Z" fill="#fbf7ee"/></svg>`;
  const petals = c => [c, ...SAKURA, KIN];
  Fx.set({
    look: {
      words: ['勝', '負', '分'],
      /* かけら：桜の花びらと、四角い金箔 */
      shape(cx, { s, c }) {
        cx.fillStyle = c; if (c === KIN) return cx.fillRect(-s * .5, -s * .5, s, s);
        cx.beginPath(); cx.moveTo(0, s); cx.bezierCurveTo(-s * 1.1, s * .2, -s * .8, -s * .9, -s * .2, -s); cx.lineTo(0, -s * .66); cx.lineTo(s * .2, -s); cx.bezierCurveTo(s * .8, -s * .9, s * 1.1, s * .2, 0, s); cx.fill();
      },
      land(ms, p, c) { layer('wland', ms, svg(enso(p, p.w * .85, c))); spray(p, petals(c), 16, .55); },
      burst(ms, p, c, n) { layer('wland', ms, svg(blot(p, p.w * .62, SUMI) + slash(p, p.w * 2.1, -38, c, .05))); spray(p, petals(c), n, .9); },
      clash(ms, a, b, p, q, mid) {
        const L = Math.hypot(innerWidth, innerHeight) * .62, m = Math.min(innerWidth, innerHeight);
        layer('wclash', ms, `${dim([p, q])}${svg(blot(mid, m * .17, SUMI, 'late') + slash(mid, L, -32, a.c, .2) + slash(mid, L, 28, b.c, .3))}<b class="wzan" style="left:${innerWidth * .74}px;top:${Math.min(mid.y + m * .44, innerHeight * .72)}px">斬</b>`);
        spray(mid, petals(a.c), 50, 1.1, ms * .36);
      },
      show(ms, o) {
        spray({ x: innerWidth / 2, y: innerHeight * .42 }, petals(o.c), 40, 1.1, ms * .3); const n = [...o.name].length;
        return layer('fxshow wshow', ms, `<i class="fxdim all"></i><div class="wbyo">${scr(o)}<i class="fus"></i><i class="fus f2"></i>${kake(o.name, '', '', o.flip)}</div><div class="wlab${o.flip ? ' flip' : ''}">${esc(o.label)}</div>`, { c: o.c, n: Math.max(4, n) + '' });
      },
      /* 筆の帯が、上から順に横切る */
      wipe: ms => layer('wwipe', ms, [SUMI, '#a51a38', KIN, '#a51a38', SUMI].map((c, i) => `<svg style="--i:${i}" viewBox="0 0 400 100" preserveAspectRatio="none"><path fill="${c}" d="${brushPath.body}"/></svg>`).join('')),
      end(me, sub) {
        if (me === false) { layer('fxend wend lose', 2200, `<i class="fxdim all"></i>${kake('無念', sub)}`); return rain(['#8d8496', '#6d6478'], 26, 1.4); }
        layer('fxend wend', 4000, `<i class="washi"></i><i class="sun"></i>${FUJI}<i class="nami"></i><i class="kumo"></i><i class="kumo k2"></i>${kake('勝利', sub, '祝')}`); rain([...SAKURA, ...SAKURA, KIN], 150, 2.6);
      },
    },
  });
  return (el, dbl) => Fx.act([el], 1250, (ms, p) => {
    const L = Math.hypot(innerWidth, innerHeight) * .7, S = [[-34, '#ff3b4e', .04], [36, KIN, .14], ...(dbl ? [[-4, '#ff3b4e', .24], [84, KIN, .3]] : [])];
    layer('wover', ms, `${dim([p])}<i class="hono" style="--x:${Math.round(p.x)}px;--y:${Math.round(p.y)}px"></i>${svg(blot(p, p.w * 1.15, '#8c1533') + [0, .1, .2, ...(dbl ? [.3, .4] : [])].map((t, i) => `<circle class="wnami" style="--t:${t}" cx="${p.x}" cy="${p.y}" r="${p.w * 1.1}" stroke="${i % 2 ? '#ff3b4e' : KIN}"/>`).join('') + S.map(([a, c, t]) => slash(p, L, a, c, t)).join(''))}`);
    spray(p, [KIN, KIN, '#ff3b4e', '#ffd98a', ...SAKURA], dbl ? 100 : 64, 1.25, ms * .1); setTimeout(shake, ms * .1); if (dbl) setTimeout(shake, ms * .42);
  });
})();
