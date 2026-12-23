/* おとるーむ — cpu.js：CPU の判断。自分の手札と、見えている盤面だけで選ぶ（相手の手札の中身・山札の順は見ない） */
const Cpu = {
  W: { dmg: 3, self: -2.4, heal: 1.8, draw: 2.2, dis: -1.2, odis: 1.8, osteal: 3, oene: 1.1, enetop: 1.1, enehand: 0.1, enetrash: 1.2, untap: 2.5, attr: 0.4, num: 0.5, take: 9, summon: 6, tstage: -3, disdmg: 1.8, exile: 0, mk: 0.2, mc: 0.2 },
  fx: s => parseFx(s).acts.reduce((t, o) => t + (Cpu.W[o.a] || 0) * o.n, 0),
  worth: d => (d.t === 'A' ? Math.max(1, Cpu.fx(d.f1) - (d.c1 || 0) * 0.7, Cpu.fx(d.f2) - (d.c2 || 0) * 0.7) : 0.3), // 舞台にいる時の強さ
  /* 手札からできる役を全部ならべる */
  sets(X, p) {
    const H = X.P[p].hand.slice().sort((a, b) => X.val(a).x - X.val(b).x).slice(0, 11).map(c => c.u), L = [];
    for (let m = 7; m < 1 << H.length; m++) { let k = 0, t = m; while (t) { k += t & 1; t >>= 1; } if (k < 3 || k > 6) continue; const u = H.filter((_, i) => (m >> i) & 1), r = X.roles(p, u); for (const a in r) L.push({ a, u, r: r[a] }); }
    return L;
  },
  scoreSet(X, p, s) {
    const P = X.P[p], O = X.P[1 - p], x = s.u.filter(u => X.val(X.find(p, 'hand', u)).x).length;
    if (s.a === 'atk') return s.r.dmg >= O.life && s.r.dmg ? 1000 : s.r.dmg * 3 + (P.life < LIFE_MAX ? s.r.heal * 1.8 : 0) - x * 1.5 - 1;
    if (s.a === 'res') { const d = X.d(X.find(p, 'hand', s.r.put)), full = P.stage.length >= STAGE_MAX ? Math.min(...P.stage.map(c => Cpu.worth(X.d(c)))) : 0; return 4 + Cpu.worth(d) * 1.5 - full * 1.5 - x * 1.5; }
    const need = P.stage.reduce((t, c) => t + (X.d(c).c1 || 0), 0), room = Math.max(0, Math.min(7, need + 2) - P.ene.length); return Math.min(room, s.r.n) * 1.15 + s.r.draw * 2.2 - x * 1.8 - 1;
  },
  bestSet(X, p) { let b = null, v = 0; for (const s of Cpu.sets(X, p)) { const q = Cpu.scoreSet(X, p, s); if (!b || q > v) { b = s; v = q; } } return { s: b, v: b ? v : 0 }; },
  /* 属性・数字を変えるとよくなる手札を探す */
  modPlan(X, p, a) {
    const base = Cpu.bestSet(X, p).v; let best = null;
    for (const c of X.P[p].hand) {
      if (X.val(c).x) continue; const { ma, mn } = c, put = () => { if (ma) c.ma = ma; else delete c.ma; if (mn) c.mn = mn; else delete c.mn; }, v = X.val(c);
      for (const t of a === 'attr' ? [v.at === 'K' ? 'C' : 'K'] : [v.no + 1, v.no - 1].filter(n => n >= 1 && n <= 6)) { if (a === 'attr') c.ma = t; else c.mn = t; const g = Cpu.bestSet(X, p).v - base; put(); if (!best || g > best.g) best = { g, u: c.u, v: t }; }
    }
    return best;
  },
  keep(X, p, c) { // 手札に残したい度合い
    const v = X.val(c); if (v.x) return 9; let s = 0;
    for (const o of X.P[p].hand) { if (o === c) continue; const w = X.val(o); if (w.x) continue; if (w.no === v.no) s += w.at === v.at ? 3 : 2; else if (Math.abs(w.no - v.no) <= 2) s += w.at === v.at ? 0.9 : 0.5; } return s;
  },
  useScore(X, p, fx, cost) {
    const P = X.P[p], O = X.P[1 - p]; let s = -cost * 0.75, dm = 0, sf = 0;
    for (const o of parseFx(fx).acts) {
      if (o.a === 'dmg') dm += o.n; if (o.a === 'self') sf += o.n;
      if (o.a === 'disdmg') { const k = Math.min(o.n, P.hand.length); dm += k; s += Cpu.W.disdmg * k; continue; }
      if (o.a === 'tstage') { s -= P.stage.map(c => Cpu.worth(X.d(c)) - (c.rest ? 0.5 : 0)).sort((a, b) => a - b).slice(0, o.n).reduce((t, v) => t + v, 0); continue; }
      if (o.a === 'attr' || o.a === 'num') { s += (Cpu.modPlan(X, p, o.a)?.g || 0) - 0.3; continue; }
      if (o.a === 'heal' && P.life >= LIFE_MAX) continue; if (o.a === 'untap') { s += Math.max(...P.stage.filter(c => c.rest).map(c => Cpu.worth(X.d(c))), 0) - 0.6; continue; }
      s += (Cpu.W[o.a] || 0) * o.n;
    }
    if (dm >= O.life && dm) return P.life > sf ? 1000 : 1; if (sf >= P.life) return -99; return s;
  },
  main(X, p, lv) {
    const L = [], P = X.P[p], nz = lv ? 0 : 4, add = (a, v) => L.push([a, v + (nz ? (Math.random() - 0.5) * nz : 0)]), b = Cpu.bestSet(X, p); if (b.s) add({ a: b.s.a, u: b.s.u }, b.v);
    for (const c of P.stage) if (!X.canUse(p, c.u)) { const e = X.effOf(c), g = X.d(c).t === 'G'; add({ a: 'use', s: c.u }, g ? (P.hand.some(h => !X.val(h).x) ? 40 : -9) : Cpu.useScore(X, p, e.fx, e.cost)); }
    if (!X.canKishi(p)) add({ a: 'kishi' }, Cpu.useScore(X, p, X.kEff(p).fx, 0) - (/untap|take/.test(X.kEff(p).fx) ? 0.5 : 0));
    L.sort((a, b) => b[1] - a[1]); return L.length && L[0][1] > 0.25 ? L[0][0] : { a: 'end' };
  },
  pick(X, r, lv = 1) {
    const { p } = r; if (r.act === 'main') return Cpu.main(X, p, lv);
    if (r.act === 'choice' && /何枚捨て/.test(r.text)) return { v: r.opts[r.opts.length - 1].v };
    if (r.act === 'choice') { const c = X.find(p, 'hand', r.us[0]), pl = c && Cpu.modPlan(X, p, 'num'); return { v: pl && pl.u === c.u && r.opts.some(o => o.v === pl.v) ? pl.v : r.opts[0].v }; }
    const P = X.P[p], O = X.P[1 - p], Z = { hand: P.hand, ene: P.ene, oene: O.ene, stage: P.stage, ostage: O.stage, trash: X.trash }[r.from], cs = r.us.map(u => Z.find(c => c.u === u)), best = f => ({ u: cs.slice().sort((a, b) => f(b) - f(a)).slice(0, r.n).map(c => c.u) });
    if (/属性を変える|数字を変える/.test(r.text)) { const pl = Cpu.modPlan(X, p, /属性/.test(r.text) ? 'attr' : 'num'); return { u: [pl && r.us.includes(pl.u) ? pl.u : r.us[0]] }; }
    if (r.from === 'hand') return /共鳴召喚する/.test(r.text) ? best(c => (X.val(c).x ? -9 : Cpu.worth(X.d(c)) * 2 - Cpu.keep(X, p, c) * 0.3)) : best(c => -Cpu.keep(X, p, c));
    if (r.from === 'stage') return /捨て札にする/.test(r.text) ? best(c => -Cpu.worth(X.d(c)) + (c.rest ? 0.5 : 0)) : best(c => Cpu.worth(X.d(c)));
    return r.from === 'ostage' ? best(c => Cpu.worth(X.d(c))) : { u: r.us.slice(0, r.n) };
  },
};
