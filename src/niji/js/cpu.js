/* にじるーむ — cpu.js：CPU の判断。見えている情報（自分の手札・盤面・表のカラーカード）だけで選ぶ */
const Cpu = {
  bonus(G, d) { // 効果のうれしさ（だいたいの見つもり）
    let v = 0;
    for (const f of parseFx(d.fx)) {
      if (!f.t) { v += f.a === 'BLOCK' ? 0.9 : 0.4; continue; }
      for (const k of f.steps) v += ({ draw: 0.8, look: 0.7, sum: 0.9, sumlog: 0.9, sumdeck: 1.1, looksum: 0.9, sp: 1.1, sumit: 0.5, useit: 0.4, pkhand: 0.7, pksum: 0.9, pkset: 0.5, sumhs: 0.9, sumset: 1, sumdead: 1, find: 0.8, oyoko: 0.6, log: 1, hand: 0.8, bottom: 0.9, tate: 0.7, flip: 0.4, rec: 0.6 }[k.a] || 0.2) * (f.t === 'enter' ? 1 : 0.6);
    }
    return Math.min(3, v);
  },
  val(G, p, l) { const s = G.P[p].line[l], d = G.d(s.c); return G.pw(p, l) / 2500 + d.cl.length * 0.7 + Cpu.bonus(G, d) * 0.5; }, // 場のライバーの価値
  keep(G, p, c) { // 手札に残したい度合い
    const d = G.d(c), P = G.P[p]; if (d.k !== 'L') return parseFx(d.fx).length ? 1.6 : 0.3;
    return d.pow / 3000 + d.cl.length * 0.5 + Cpu.bonus(G, d) * 0.5 - Math.max(0, d.cost - 5) * 0.5 - P.hand.filter(x => sameNo(x.id, c.id)).length * 0.2;
  },
  call(G, p, cols) { // カラーコールの当たりやすさと、いちばんよいねらい
    const O = G.P[1 - p], L = O.col.map((z, i) => ({ z, i })).filter(x => x.z), hid = L.filter(x => !x.z.up), up = L.find(x => x.z.up && cols.includes(x.z.c)); if (up) return { r: 1, i: up.i };
    const unk = hid.filter(x => cols.includes(x.z.c)).length; // 裏の色は「まだ出ていない色」の数だけで見る（どこにあるかは見ない）
    return hid.length ? { r: unk / hid.length, i: hid[0].i } : { r: 0, i: L[0]?.i ?? 0 };
  },
  evt(G, p, d) { // イベント・起動の使いどき
    let v = 0; const q = 1 - p;
    for (const f of parseFx(d.fx)) {
      if (f.t !== 'use' && f.t !== 'main' && f.t !== 'enter') continue; if (!f.conds.every(k => G.cond(k, { p, c: { u: -1, id: d.id } }))) continue;
      for (const k of f.steps) {
        const F = parseF(k.f), opp = F.o || k.f === 'a' || F.a, tg = opp ? G.field(q, F, { p, c: { u: -1, id: d.id } }) : [];
        if (['log', 'hand', 'bottom', 'set'].includes(k.a) && opp) { const a = tg.map(l => Cpu.val(G, q, l)); v += F.a ? a.reduce((x, y) => x + y, 0) - (F.o ? 0 : G.P[p].line.reduce((t, s, l) => t + (s ? Cpu.val(G, p, l) : 0), 0)) : Math.max(0, ...a); }
        else if (k.a === 'pow' && +k.n < 0) v += tg.length ? 1 : 0; else if (k.a === 'pow') v += G.P[p].line.some(s => s && !s.yoko) && G.P[q].line.some(s => s && s.yoko) && G.round > 1 ? 1.2 : 0;
        else if (['draw', 'drawto', 'look', 'flip', 'oflip', 'mill', 'sum', 'sumlog', 'sumdeck', 'looksum', 'rec', 'sp', 'tate', 'yoko', 'nostand', 'sumit', 'useit', 'pkhand', 'pksum', 'pkset', 'find', 'sumset', 'sumhs', 'sumeach'].includes(k.a)) v += 0.8; else if (k.a === 'duel') v += G.P[q].line.some(Boolean) ? 2 : 0; else if (k.a === 'reveal') v += 0.3;
      }
    }
    return v;
  },
  pick(G, r, level = 1) {
    const { p, act, opts } = r, q = 1 - p, P = G.P[p], no = opts.findIndex(o => o.k === 'no'), loose = () => (level ? 0 : (Math.random() - 0.5) * 4);
    const best = (f, min = -1e9) => { let b = no, bv = min; const S = (Cpu.pts = []); opts.forEach((o, i) => { if (['no', 'man'].includes(o.k)) return; const v = f(o) + loose(); S[i] = v; if (v > bv) { bv = v; b = i; } }); return b < 0 ? 0 : b; };
    switch (act) {
      case 'mulligan': return P.hand.filter(c => G.d(c).k === 'L' && G.d(c).cost <= 3).length < 2 ? 1 : 0;
      case 'main': {
        const X = (G.cx ||= {}), n = (X.cnt = X.key === G.round ? X.cnt + 1 : 0); X.key = G.round; if (n > 25) return no; // 同じターンに選びすぎない（試合ごとに数える。先読みの写しにも引きつぐ）
        const full = !P.line.includes(null);
        return best(o => {
          const d = G.d(o.c); if (o.k === 'skill') return 0.5 + Cpu.evt(G, p, d); const rest = P.hand.filter(c => c !== o.c).map(c => Cpu.keep(G, p, c)).sort((a, b) => a - b).slice(0, o.pay), short = o.pay - rest.length, price = rest.reduce((t, v) => t + 0.25 + Math.max(0, v) * 0.3, 0) + short * 2.2;
          if (o.k === 'use') return d.k === 'S' ? (P.stage ? -1 : 1.4 - price * 0.6) : Cpu.evt(G, p, d) - 0.4 - price;
          return d.pow / 2600 + d.cl.length * 0.8 + Cpu.bonus(G, d) * 0.6 - price - (full ? Cpu.val(G, p, o.l) + 0.6 : 0);
        }, 0.15);
      }
      case 'cost': return best(o => (o.k === 'yes' ? 99 : o.k === 'hand' ? 5 - Cpu.keep(G, p, o.c) : 1.5 - Cpu.val(G, p, o.l) + (P.line[o.l].yoko ? 0.5 : 0)));
      case 'act': {
        const O = G.P[q], danger = P.niji.length >= 5;
        return best(o => {
          const mine = Cpu.val(G, p, o.l), blk = G.stat(p, o.l, 'BLOCK') && (danger || P.niji.length >= 4) ? 0.9 : 0;
          if (o.k === 'atk') { const a = G.pw(p, o.l), b = G.pw(q, o.l2), v = Cpu.val(G, q, o.l2); return (a > b ? 0.5 + v * 0.45 - a / 40000 : a === b ? (v - mine) * 0.6 : -3) - blk; }
          const c = Cpu.call(G, p, G.colors(p, o.l)), left = 7 - O.niji.length; return c.r * (left === 1 ? 50 : 1.7 + O.niji.length * 0.15) + 0.15 - blk - G.colors(p, o.l).length * 0.01;
        }, 0);
      }
      case 'color': { const own = opts[0].p === p; if (own) return r.bad === 'flipme' && no >= 0 ? no : 0; const cols = r.cols || ''; return Math.max(0, opts.findIndex(o => o.up && cols.includes(o.v)) >= 0 ? opts.findIndex(o => o.up && cols.includes(o.v)) : opts.findIndex(o => o.k === 'color' && !o.up)); }
      case 'block': { const a = G.pw(q, r.from), mv = Cpu.val(G, q, r.from), hot = r.to === null ? (P.niji.length >= 6 ? 50 : P.niji.length * 0.3) : Cpu.val(G, p, r.to) * 0.5; return best(o => { const b = G.pw(p, o.l), v = Cpu.val(G, p, o.l); return (b > a ? mv + 0.6 : b === a ? mv - v + 0.4 : -v) + hot; }, 0.1); }
      case 'set': return P.set ? no : best(o => Cpu.keep(G, p, o.c));
      case 'btn': if (r.bad === 'name') { const seen = [...G.P[q].niji, ...G.P[q].col.filter(z => z && z.up).map(z => z.c)]; return Math.max(0, opts.findIndex(o => !seen.includes(o.v))); } return 0; // 宣言は、まだ出ていない色から
      case 'tgt': case 'slot': if (r.bad === 'duel') return /1枚目/.test(r.text) ? best(o => G.pw(o.p, o.l) + (o.p === p ? 1 : 0)) : best(o => (o.p === q ? Cpu.val(G, q, o.l) : -Cpu.val(G, p, o.l)));
         return best(o => { const v = Cpu.val(G, o.p, o.l), s = G.P[o.p].line[o.l], b = r.bad || ''; if (o.p === q) return v + (b.startsWith('dmg') && G.pw(q, o.l) <= +b.slice(3) ? 2 : 0) + ((b === 'yoko' || b === 'tate') && s.yoko ? -5 : 0) + (b === 'hold' && !s.yoko ? -2 : 0); return b === 'kill' || b === 'yoko' ? -v + (no >= 0 ? 1.2 : 0) : v + (b === 'tate' && !s.yoko ? -9 : 0) + (b === '' && s.yoko ? -2 : 0); }, no >= 0 ? 0 : -1e9);
      case 'card': return best(o => (['disc', 'topdeck', 'bothand', 'underhand', 'botlog'].includes(r.bad) ? 3 - Cpu.keep(G, p, o.c) : Cpu.keep(G, p, o.c) + G.d(o.c).cost * 0.2 + 1), no >= 0 ? 0 : -1e9);
      case 'yn': return 0;
    }
    const i = opts.findIndex(o => !['no', 'man'].includes(o.k)); return Math.max(0, i);
  },
  /* 先読み（card/c-look.js）に渡すもの */
  look: {
    n: 400, min: 6, z: 1, max: 12, acts: ['main', 'act', 'block', 'set'],
    /* 見えていないカード（2人のデッキ、相手の手札とセットカード）と、裏のカラーカードの色を配り直す */
    deal(g, p, rnd) {
      const mix = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
      for (const s of [0, 1]) {
        const P = g.P[s], opp = s !== p, pool = mix([...P.deck, ...(opp ? P.hand : []), ...(opp && P.set ? [P.set] : [])]);
        if (opp) { P.hand = P.hand.map(() => pool.pop()); if (P.set) P.set = pool.pop(); } P.deck = pool;
        const H = P.col.filter(z => z && !z.up), c = mix(H.map(z => z.c)); H.forEach((z, i) => (z.c = c[i]));
      }
    },
    key: (X, r, o) => (o.k === 'no' ? 'no' : r.act === 'main' ? [o.k, noOf(o.c.id), o.i, o.pay, X.P[r.p].line[o.l] ? o.l : ''].join() : r.act === 'set' ? noOf(o.c.id) : [o.k, o.l, o.l2].join()),
    value: (g, p) => (g.winner === p ? 1 : 0),
    /* 試す手：ふだんの手を先頭に、同じ手をまとめて、よさそうな順に。「終わる」はいつも試す */
    cands(X, r) {
      const K = Cpu.look; Cpu.pts = []; const h = Cpu.pick(X, r, 1), S = Cpu.pts; if (r.opts.length < 2 || !K.acts.includes(r.act)) return [h];
      const seen = new Set([K.key(X, r, r.opts[h])]), L = [];
      r.opts.forEach((o, i) => { if (o.k === 'man') return; const k = K.key(X, r, o); if (seen.has(k)) return; seen.add(k); L.push([i, o.k === 'no' ? 99 : S[i] ?? 0]); });
      return [h, ...L.sort((a, b) => b[1] - a[1]).slice(0, K.max - 1).map(x => x[0])];
    },
  },
};
if (typeof module !== 'undefined') module.exports = { Cpu };
