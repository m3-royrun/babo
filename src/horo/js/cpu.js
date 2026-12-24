/* ほろるーむ — cpu.js：CPU の判断。見えている情報（自分の手札・盤面・エナ）だけで選ぶ */
const BONUS = new Set(['healany', 'enatrash', 'playcol', 'searchw', 'searchdbl', 'reveal', 'swapopp', 'playany', 'gravewany', 'gangdraw', 'gangunuse', 'hurtany', 'hurtgang']);
const Cpu = {
  /* 点の付け方。自己対戦で少しずつ変えて、前より勝てた時だけ残した値（先読みなしどうしで、前の値に約61%）。
   * bs bd bc bdn bl kill cris＝盤面の見こみ / draw〜we＝登場時などの効果 / kp〜kd＝手札に残す度合い / o1 oc on od＝ラインの結果 / pe pc bt hit＝ワザ・ブースト / en〜enh＝エナに置くか / ec ec7 es mt tt＝出すか */
  W: { bs: 1283.47, bd: 1.54, bc: 0.245, bdn: -0.793, bl: 0.4, kill: 2.9, cris: 3, hl: 0, dl: 0, draw: 0.8, healany: 0.4, enatrash: -1.883, playcol: 1.2, searchw: 0.469, searchdbl: 0.469, reveal: 0.6, swapopp: 0.4, playany: 1.2, gravewany: 0.8, gangdraw: 1.362, gangunuse: 0.2, hurtany: -0.751, hurtgang: -0.6, etc: 0.2, we: 0.4, kp: 2500, kb: 0.5, kw: 0.8, kwn: -0.09, kc: 4.442, kcv: 2.5, kl: 0.747, kh: 1.5, kd: 0.303, oc: 0.45, on: 0.4, o1: 1, od: 2.2, pe: 0.55, pc: 0.845, bt: 0.2, hit: 2, en: 9, en2: 6, enh: 2.253, ec: 0.5, ec7: 0.621, es: 0.8, mt: 0.15, tt: 0.246 },
  // 盤面の見こみ：各ラインの勝ちやすさ × ダメージ
  board(G, p) {
    const q = 1 - p, W = Cpu.W, hp = 1 + W.hl * (1 - G.P[p].hearts.filter(h => !h.down).length / 5), hq = 1 + W.dl * (1 - G.P[q].hearts.filter(h => !h.down).length / 5); let v = 0;
    for (let l = 0; l < 5; l++) {
      const a = G.P[p].line[l], b = G.P[q].line[l];
      if (!a && !b) continue;
      const d = a && b ? (G.pw(p, l) - G.pw(q, l)) / W.bs : a ? 9 : -9, w = 1 / (1 + Math.exp(-d));
      const crisis = G.P[p].hearts.length ? hp : W.cris, kill = G.P[q].hearts.length ? hq : W.kill;
      if (a) v += w * W.bd * G.pdmg(p, l) * kill + W.bc * G.cost(p, l) + (a.down ? W.bdn : 0);
      if (b) v -= (1 - w) * W.bd * Math.max(0, G.pdmg(q, l) - (a ? G.stat(p, l, 'BAR') : 0)) * crisis;
      if (!l) v += w * W.bl;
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
      if (f.t === 'enter') v += f.a === 'draw' ? Cpu.W.draw * (+f.n || 1) : BONUS.has(f.a) ? Cpu.W[f.a] : Cpu.W.etc;
      if (f.t === 'win' || f.t === 'end') v += Cpu.W.we;
    }
    return v;
  },
  keep(G, p, c) { // 手札に残したい度合い
    const d = G.d(c), P = G.P[p], K = Cpu.W, n = P.ena.length, has = P.ena.some(e => G.d(e.c).c === d.c);
    let v = d.pow / K.kp + Cpu.bonus(G, c) + (d.b ? K.kb : 0);
    if (d.k === 'W') v += K.kw - P.hand.filter(x => G.d(x).k === 'W').length * K.kwn;
    if (d.k === 'H' && d.cost > n + K.kc) v -= K.kcv;
    if (d.k === 'H' && d.cost <= 3 && n < 4) v += K.kl;
    if (!has) v -= K.kh;
    return v - P.hand.filter(x => sameNo(x.id, c.id)).length * K.kd;
  },
  // このラインの結果の価値
  outcome(G, p, l, my, op, dmg) {
    const q = 1 - p, a = G.P[p].line[l], b = G.P[q].line[l];
    const hv = (s, r) => (s ? (s.down && !G.stat(r, l, 'IND') ? Cpu.W.o1 + Cpu.W.oc * G.cost(r, l) + Cpu.W.on * (s.cs.length - 1) : 1) : 0);
    if (a && (!b || my > op)) return Cpu.W.od * Math.max(0, dmg - (b ? G.stat(q, l, 'BAR') : 0)) * (G.P[q].hearts.length ? 1 : 40) + hv(b, q);
    if (a && b && my === op) return hv(b, q) - hv(a, p);
    return -Cpu.W.od * Math.max(0, G.pdmg(q, l) - (a ? G.stat(p, l, 'BAR') : 0)) * (G.P[p].hearts.length ? 1 : 40) - hv(a, p);
  },
  battle(G, r) {
    const { p, opts } = r, l = G.bl, no = opts.length - 1, my = G.pw(p, l), op = G.pw(1 - p, l), b = G.P[1 - p].line[l];
    const now = Cpu.outcome(G, p, l, my, op, G.pdmg(p, l)), up = !G.noup(p, l);
    const sk = opts.slice(0, -1).map((o, i) => ({ o, i, add: up ? o.add : 0, x: o.as === 'W' && parseFx(G.d(o.c).fx).some(f => f.a === 'X') ? 1 : 0, hit: parseFx(G.d(o.c).fx).some(f => f.a === 'hit'), lose: parseFx(G.d(o.c).fx).some(f => f.a === 'disall') ? Math.max(0, G.P[p].hand.length - 1) * 0.6 : 0 }));
    let best = null;
    const price = (o, m = 1) => o.pay * Cpu.W.pe + Cpu.W.pc * m;
    for (const s of sk) {
      const g = Cpu.outcome(G, p, l, my + s.add, op, G.pdmg(p, l) + s.x) - now + (s.hit && G.P[1 - p].hearts.length ? Cpu.W.hit : 0) - price(s.o) - s.lose;
      if (g > Cpu.W.bt && (!best || g > best.g)) best = { g, i: s.i };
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
      case 'charge': { const n = P.ena.length; if (n >= Cpu.W.en || (n >= Cpu.W.en2 && P.hand.length <= Cpu.W.enh) || P.hand.length <= 1) return no; return bestBy(o => -Cpu.keep(G, p, o.c) + loose())[0]; }
      case 'main': {
        if (opts.length === 1) return 0;
        const base = Cpu.board(G, p), ec = P.hand.length > 7 ? Cpu.W.ec7 : Cpu.W.ec;
        const [i, v] = bestBy(o => Cpu.sim(G, p, o, o.c) - base + Cpu.bonus(G, o.c) - o.pay * ec - (opts.some(q => q.c && q.c !== o.c) && parseFx(G.d(o.c).fx).some(f => f.a === 'endsum') ? Cpu.W.es : 0) + loose()); // 召喚が終わるカードは、ほかに出すものがあるなら後まわし
        return v > Cpu.W.mt ? i : no;
      }
      case 'battle': return !level && Math.random() < 0.4 ? no : Cpu.battle(G, r);
      case 'trigger': {
        const i = opts.findIndex(o => o.k === 'draw' || o.k === 'last'); if (i >= 0) return P.deck.length > 4 ? i : no;
        const base = Cpu.board(G, p), [b, v] = bestBy(o => Cpu.sim(G, p, o, o.c) - base + Cpu.bonus(G, o.c));
        return v > Cpu.W.tt ? b : no;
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
  /* 先読み（card/c-look.js）に渡すもの */
  look: {
    deep: 1, n: 200, min: 6, z: 1, max: 14, acts: ['main', 'battle', 'charge', 'trigger'],
    /* 見えていないカード（2人の山札とハート、相手の手札）を、持ち主ごとに混ぜて配り直す */
    deal(g, p, rnd) {
      g.rand = rnd;
      for (const s of [0, 1]) { const P = g.P[s], opp = s !== p, pool = g.shuffle([...P.deck, ...P.hearts.map(h => h.c), ...(opp ? P.hand : [])]); P.hearts.forEach(h => (h.c = pool.pop())); if (opp) P.hand = P.hand.map(() => pool.pop()); P.deck = pool; }
    },
    value: (g, p) => (g.winner === p ? 1 : 0),
    /* 盤面の見きわめ（net.js）に入れる数。p の側だけを見たもの。項目や並びを変えたら、学習し直す */
    feat(G, p) {
      const q = 1 - p, P = G.P[p], O = G.P[q], E = P.ena, L = []; let hp = 0, n = 0, pw = 0, co = 0, dn = 0, un = 0, bar = 0, win = 0, out = 0, fx = 0;
      for (const h of P.hearts) hp += h.down ? 1 : 2;
      for (let l = 0; l < 5; l++) {
        const s = P.line[l], o = O.line[l], w = s ? G.pw(p, l) : 0, x = o ? G.pw(q, l) : 0, d = s ? G.pdmg(p, l) : 0; if (o || s) out += Math.max(-12, Math.min(12, Cpu.outcome(G, p, l, w, x, d))); L.push(s ? 1 : 0, w / 5000, s && s.down ? 1 : 0, s ? d / 2 : 0, s && w > x ? 1 : 0);
        if (!s) continue; n++; pw += w / 5000; co += G.cost(p, l); if (s.down) dn++; un += s.cs.length - 1; bar += G.stat(p, l, 'BAR'); if (w > x) win++; fx += Cpu.bonus(G, G.top(p, l));
      }
      let u = 0, hw = 0, hh = 0, hv = 0, hb = 0; for (const e of E) if (!e.used) u++; for (const c of P.hand) { const d = G.d(c), x = Cpu.keep(G, p, c); if (d.k === 'W') hw++; else if (d.cost <= E.length + 1) hh++; hv += x; hb = Math.max(hb, x); }
      return [...stair(hp, 10), P.hearts.length / 5, n / 5, pw / 3, co / 10, dn / 3, un / 4, bar / 3, ...L, win / 5, out / 8, fx / 2, E.length / 6, E.length > 5 ? 1 : 0, u / 6, new Set(E.map(e => G.d(e.c).c)).size / 3, Math.min(P.hand.length, 10) / 5, hw / 3, hh / 4, hv / 8, hb / 4, P.deck.length < 8 ? (8 - P.deck.length) / 8 : 0, G.first === p ? 1 : 0, Cpu.board(G, p) / 10];
    },
    /* 試す手：ふだんの手を先頭に、同じカード・同じ場所の手をまとめて、よさそうな順に */
    cands(X, r) {
      const h = Cpu.pick(X, r, 1), p = r.p, K = Cpu.look, L = [h]; if (r.opts.length < 2 || !K.acts.includes(r.act)) return L;
      const key = o => (o.k === 'no' || !o.c ? o.k + (o.l ?? '') + o.label : [o.k, X.d(o.c).n, o.l, o.l2, o.mode, o.as, o.pay].join()), seen = new Set([key(r.opts[h])]), R = [];
      r.opts.forEach((o, i) => { const k = key(o); if (seen.has(k)) return; seen.add(k); R.push([i, o.k === 'no' ? 99 : r.act === 'main' ? Cpu.sim(X, p, o, o.c) + Cpu.bonus(X, o.c) - o.pay * 0.5 : r.act === 'charge' ? -Cpu.keep(X, p, o.c) : 0]); });
      return [h, ...R.sort((a, b) => b[1] - a[1]).slice(0, K.max - 1).map(x => x[0])];
    },
  },
};
if (typeof module !== 'undefined') module.exports = { Cpu };
