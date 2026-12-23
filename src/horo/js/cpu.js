/* ほろるーむ — cpu.js：CPU の判断。見えている情報（自分の手札・盤面・エナ）だけで選ぶ */
const Cpu = {
  // 盤面の見こみ：各ラインの勝ちやすさ × ダメージ
  board(G, p) {
    const q = 1 - p; let v = 0;
    for (let l = 0; l < 5; l++) {
      const a = G.P[p].line[l], b = G.P[q].line[l];
      if (!a && !b) continue;
      const d = a && b ? (G.pw(p, l) - G.pw(q, l)) / 2200 : a ? 9 : -9, w = 1 / (1 + Math.exp(-d));
      const crisis = G.P[p].hearts.length ? 1 : 3, kill = G.P[q].hearts.length ? 1 : 3;
      if (a) v += w * 2.2 * G.pdmg(p, l) * kill + 0.12 * G.cost(p, l) + (a.down ? -0.7 : 0);
      if (b) v -= (1 - w) * 2.2 * Math.max(0, G.pdmg(q, l) - (a ? G.stat(p, l, 'BAR') : 0)) * crisis;
      if (!l) v += w * 0.4;
    }
    return v;
  },
  sim(G, p, o, c) {
    const L = G.P[p].line, keep = L.slice();
    if (o.mode === 'new') L[o.l] = { cs: [c], down: false };
    else { L[o.l] = { cs: [...L[o.l].cs, ...(o.l2 != null ? L[o.l2].cs : []), c], down: false }; if (o.l2 != null) L[o.l2] = null; }
    const v = Cpu.board(G, p); G.P[p].line = keep; return v;
  },
  bonus(G, c) {
    let v = 0;
    for (const f of parseFx(G.d(c).fx)) {
      if (f.t === 'enter') v += { draw: 0.8 * (+f.n || 1), healany: 0.4, enatrash: -1.2, playcol: 1.2, searchw: 0.7, reveal: 0.6, swapopp: 0.4, playany: 1.2, gravewany: 0.8, gangdraw: 0.8, gangunuse: 0.2, hurtany: -0.6, hurtgang: -0.6 }[f.a] || 0.2;
      if (f.t === 'win' || f.t === 'end') v += 0.4;
    }
    return v;
  },
  keep(G, p, c) { // 手札に残したい度合い
    const d = G.d(c), P = G.P[p], n = P.ena.length, has = P.ena.some(e => G.d(e.c).c === d.c);
    let v = d.pow / 2500 + Cpu.bonus(G, c) + (d.b ? 0.5 : 0);
    if (d.k === 'W') v += 0.8 - P.hand.filter(x => G.d(x).k === 'W').length * 0.4;
    if (d.k === 'H' && d.cost > n + 3) v -= 2.5;
    if (d.k === 'H' && d.cost <= 3 && n < 4) v += 1.5;
    if (!has) v -= 1.5;
    return v - P.hand.filter(x => sameNo(x.id, c.id)).length * 0.3;
  },
  // このラインの結果の価値
  outcome(G, p, l, my, op, dmg) {
    const q = 1 - p, a = G.P[p].line[l], b = G.P[q].line[l];
    const hv = (s, r) => (s ? (s.down && !G.stat(r, l, 'IND') ? 1 + 0.45 * G.cost(r, l) + 0.4 * (s.cs.length - 1) : 1) : 0);
    if (a && (!b || my > op)) return 2.2 * Math.max(0, dmg - (b ? G.stat(q, l, 'BAR') : 0)) * (G.P[q].hearts.length ? 1 : 40) + hv(b, q);
    if (a && b && my === op) return hv(b, q) - hv(a, p);
    return -2.2 * Math.max(0, G.pdmg(q, l) - (a ? G.stat(p, l, 'BAR') : 0)) * (G.P[p].hearts.length ? 1 : 40) - hv(a, p);
  },
  battle(G, r) {
    const { p, opts } = r, l = G.bl, no = opts.length - 1, my = G.pw(p, l), op = G.pw(1 - p, l), b = G.P[1 - p].line[l];
    const now = Cpu.outcome(G, p, l, my, op, G.pdmg(p, l)), up = !G.noup(p, l);
    const sk = opts.slice(0, -1).map((o, i) => ({ o, i, add: up ? o.add : 0, x: o.as === 'W' && parseFx(G.d(o.c).fx).some(f => f.a === 'X') ? 1 : 0, hit: parseFx(G.d(o.c).fx).some(f => f.a === 'hit'), lose: parseFx(G.d(o.c).fx).some(f => f.a === 'disall') ? Math.max(0, G.P[p].hand.length - 1) * 0.6 : 0 }));
    let best = null;
    const price = (o, m = 1) => o.pay * 0.55 + 0.75 * m;
    for (const s of sk) {
      const g = Cpu.outcome(G, p, l, my + s.add, op, G.pdmg(p, l) + s.x) - now + (s.hit && G.P[1 - p].hearts.length ? 2 : 0) - price(s.o) - s.lose;
      if (g > 0.2 && (!best || g > best.g)) best = { g, i: s.i };
    }
    if (best) return best.i;
    if (b && my <= op && up) { // 1枚で足りないとき、重ねれば届くか
      let e = G.P[p].ena.filter(e => !e.used).length, sum = 0, cost = 0, used = [];
      for (const s of sk.slice().sort((a, b) => b.add / b.o.pay - a.add / a.o.pay)) { if (s.o.pay > e || used.includes(s.o.u)) continue; e -= s.o.pay; sum += s.add; cost += price(s.o); used.push(s.o.u); if (my + sum > op) { if (Cpu.outcome(G, p, l, my + sum, op, G.pdmg(p, l)) - now - cost > 0.5) return s.i !== undefined ? sk.find(t => t.o.u === used[0]).i : no; break; } }
    }
    return no;
  },
  pick(G, r, level = 1) {
    const { p, act, opts } = r, P = G.P[p], no = opts.findIndex(o => o.k === 'no');
    const bestBy = f => { let b = 0, bv = -1e9; opts.forEach((o, i) => { if (o.k === 'no') return; const v = f(o); if (v > bv) { bv = v; b = i; } }); return [b, bv]; };
    const loose = () => (level ? 0 : (Math.random() - 0.5) * 5);
    switch (act) {
      case 'mulligan': return P.hand.filter(c => G.d(c).k === 'H' && G.d(c).cost <= 3).length < 2 ? 1 : 0;
      case 'charge': { const n = P.ena.length; if (n >= 9 || (n >= 6 && P.hand.length <= 3) || P.hand.length <= 1) return no; return bestBy(o => -Cpu.keep(G, p, o.c) + loose())[0]; }
      case 'main': {
        if (opts.length === 1) return 0;
        const base = Cpu.board(G, p), ec = P.hand.length > 7 ? 0.3 : 0.5;
        const [i, v] = bestBy(o => Cpu.sim(G, p, o, o.c) - base + Cpu.bonus(G, o.c) - o.pay * ec - (opts.some(q => q.c && q.c !== o.c) && parseFx(G.d(o.c).fx).some(f => f.a === 'endsum') ? 0.8 : 0) + loose()); // 召喚が終わるカードは、ほかに出すものがあるなら後まわし
        return v > 0.15 ? i : no;
      }
      case 'battle': return !level && Math.random() < 0.4 ? no : Cpu.battle(G, r);
      case 'trigger': {
        const i = opts.findIndex(o => o.k === 'draw' || o.k === 'last'); if (i >= 0) return P.deck.length > 4 ? i : no;
        const base = Cpu.board(G, p), [b, v] = bestBy(o => Cpu.sim(G, p, o, o.c) - base + Cpu.bonus(G, o.c));
        return v > 0.4 ? b : no;
      }
      case 'swap': case 'swapopp': {
        const s = act === 'swap' ? p : 1 - p, L = G.P[s].line, base = Cpu.board(G, p);
        const [i, v] = bestBy(o => { [L[r.from], L[o.l]] = [L[o.l], L[r.from]]; const v = Cpu.board(G, p); [L[r.from], L[o.l]] = [L[o.l], L[r.from]]; return v; });
        return v > base + 0.2 ? i : no;
      }
      case 'move': { const L = P.line, base = Cpu.board(G, p); const [i, v] = bestBy(o => { L[o.l] = L[r.from]; L[r.from] = null; const v = Cpu.board(G, p); L[r.from] = L[o.l]; L[o.l] = null; return v; }); return v > base + 0.2 ? i : no; }
      case 'heal': return bestBy(o => (P.line[o.l].down ? 10 + G.cost(p, o.l) : 0))[0];
      case 'discard': case 'tuck': case 'enaput': return bestBy(o => -Cpu.keep(G, p, o.c))[0];
      case 'tuckto': return bestBy(o => G.cost(p, o.l))[0];
      case 'playfree': return bestBy(o => G.d(o.c).pow + Cpu.bonus(G, o.c) * 1000)[0];
      case 'peek': return Cpu.keep(G, p, r.show[0]) < 0.8 ? 1 : 0;
      case 'hurt': { const [i, v] = bestBy(o => (P.line[o.l].down && !G.stat(p, o.l, 'IND') ? -5 - G.cost(p, o.l) : 0) - G.cost(p, o.l) * 0.1); return v < -5 && no >= 0 ? no : i; } // まだダウンしていないものを選ぶ
      case 'enaplay': return bestBy(o => { const d = G.d(o.c); return (d.k === 'H' && d.cost <= 2 && P.line.includes(null) ? 5 + d.pow / 1000 : 0) + (o.e.used ? 1 : 0); })[0];
      case 'enahand': return bestBy(o => Cpu.keep(G, p, o.c) + (o.e.used ? 1 : 0))[0];
      case 'enaswap': { const [i, v] = bestBy(o => Cpu.keep(G, p, o.c) + (o.e.used ? 1 : 0)); return v > Math.min(...P.hand.map(c => Cpu.keep(G, p, c))) + 1.5 ? i : no; } // 手札のいらない札と、ほしいエナを入れかえる
      case 'pay': { const e = G.autoPay(p, r.n || 1, r.need, !r.need)[0]; return Math.max(0, opts.findIndex(o => o.i === P.ena.indexOf(e))); }
      case 'enatrash': return bestBy(o => (o.e.used ? 5 : 0) + P.ena.filter(e => G.d(e.c).c === G.d(o.c).c).length)[0];
      case 'discw': return P.ena.some(e => e.used) && P.hand.length > 5 ? 0 : no;
      case 'gravew': case 'next': case 'enaw': case 'search': return bestBy(o => G.d(o.c).pow)[0];
    }
    return 0;
  },
};
if (typeof module !== 'undefined') module.exports = { Cpu };
