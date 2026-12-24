/* おとるーむ — cpu.js：CPU の判断。自分の手札と、見えている盤面だけで選ぶ（相手の手札の中身・山札の順は見ない） */
const Cpu = {
  /* 点の付け方。自己対戦で少しずつ変えて、前より勝てた時だけ残した値（先読みなしどうしで、前の値に約82%）。
   * dmg〜mc＝効果1つの点 / wc wx wmin＝舞台にいる時の強さ / sd sh sx s0＝直接攻撃 / r0 rw rf＝共鳴召喚 / e1 ed ex e0 er＝エネルギー変換
   * k3 k2 kn km＝手札に残す組み合わせ / uc um ut end kk＝効果を使うか / lo lp＝残りライフでの重み / ps pk＝効果で召喚する1枚 */
  W: { dmg: 2.755, self: -2.4, heal: 1.8, draw: 1.243, dis: -0.805, odis: 1.853, osteal: 3, oene: 1.1, enetop: 1.1, enehand: 0.1, enetrash: 1.317, untap: 2.578, attr: 0.401, num: 0.245, take: 11.422, summon: 6, tstage: -4.022, disdmg: 1.693, exile: 0, mk: 0.2, mc: 0.2, wc: 0.7, wx: 0.516, wmin: 0.745, sd: 3.817, sh: 1.8, sx: 2.747, s0: -0.457, r0: 3.279, rw: 0.762, rf: 1.5, e1: 1.515, ed: 2.2, ex: 0.737, e0: -1, er: 1.485, k3: 3, k2: 2, kn: 1.229, km: 0.5, uc: 0.75, um: -0.068, ut: 0.6, end: 0.25, kk: 0.5, lo: 0, lp: 0.073, ps: 2.011, pk: 0.3 },
  fx: s => parseFx(s).acts.reduce((t, o) => t + (Cpu.W[o.a] || 0) * o.n, 0),
  worth: d => (d.t === 'A' ? Math.max(Cpu.W.wmin, Cpu.fx(d.f1) - (d.c1 || 0) * Cpu.W.wc, Cpu.fx(d.f2) - (d.c2 || 0) * Cpu.W.wc) : Cpu.W.wx), // 舞台にいる時の強さ
  /* 相手の残りライフが少ないほどダメージを、自分が少ないほど回復と自分へのダメージを重く見る */
  lowO: (X, p) => 1 + Cpu.W.lo * (1 - X.P[1 - p].life / LIFE_MAX), lowP: (X, p) => 1 + Cpu.W.lp * (1 - X.P[p].life / LIFE_MAX),
  noheal(X, p) { const P = X.P[p], d = X.db[P.k]; return P.life >= LIFE_MAX || (P.aw ? d.p2 : d.p1) === 'noheal'; },
  /* 手札からできる役を全部ならべて、点数をつける。f(手札の並び, どれを使うか（ビット）, 役, 点) */
  sets(X, p, f) {
    const W = Cpu.W, P = X.P[p], O = X.P[1 - p], H = P.hand.slice().sort((a, b) => X.val(a).x - X.val(b).x).slice(0, 11), n = H.length, x = [], at = [], no = [], md = [], put = [], lo = Cpu.lowO(X, p), hl = Cpu.noheal(X, p) ? 0 : W.sh * Cpu.lowP(X, p);
    for (const c of H) { const v = X.val(c); x.push(v.x); at.push(v.at); no.push(v.no); md.push(v.mod); put.push(v.x ? 0 : Cpu.worth(X.d(c)) * W.rw); }
    let need = 0; for (const c of P.stage) need += X.d(c).c1 || 0; const room = Math.max(0, Math.min(7, need + W.er) - P.ene.length), full = P.stage.length >= STAGE_MAX ? Math.min(...P.stage.map(c => Cpu.worth(X.d(c)))) : 0;
    for (let m = 7; m < 1 << n; m++) {
      let k = 0, nx = 0, mask = 0, dup = false, mn = 9, mx = 0, a0 = '', same = true, pt = -1;
      for (let i = 0; i < n; i++) { if (!((m >> i) & 1)) continue; k++; if (x[i]) continue; nx++; if (!a0) a0 = at[i]; else if (at[i] !== a0) same = false; const b = 1 << no[i]; if (mask & b) dup = true; mask |= b; if (no[i] < mn) mn = no[i]; if (no[i] > mx) mx = no[i]; if (pt < 0 && !md[i]) pt = i; }
      if (k < 3 || k > 6 || !nx) continue; const xx = k - nx;
      if (k === 3 && mn === mx) { const dmg = Math.max(0, 2 - xx); f(H, m, 'atk', dmg >= O.life && dmg ? 1000 : dmg * W.sd * lo + (same ? hl : 0) - xx * W.sx + W.s0); if (same && pt >= 0) f(H, m, 'res', W.r0 + put[pt] - full * W.rf - xx * W.sx); }
      if (!dup && mx - mn < k) f(H, m, 'ene', Math.min(room, nx) * W.e1 + (same ? W.ed : 0) - xx * W.ex + W.e0);
    }
  },
  ansOf: (H, m, a) => ({ a, u: H.filter((_, i) => (m >> i) & 1).map(c => c.u) }),
  bestSet(X, p) { let b = 0, k = '', v = 0, L = null; Cpu.sets(X, p, (H, m, a, q) => { if (!k || q > v) { b = m; k = a; v = q; L = H; } }); return { s: k ? Cpu.ansOf(L, b, k) : null, v }; },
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
    for (const o of X.P[p].hand) { if (o === c) continue; const w = X.val(o); if (w.x) continue; if (w.no === v.no) s += w.at === v.at ? Cpu.W.k3 : Cpu.W.k2; else if (Math.abs(w.no - v.no) <= 2) s += w.at === v.at ? Cpu.W.kn : Cpu.W.km; } return s;
  },
  useScore(X, p, fx, cost) {
    const P = X.P[p], O = X.P[1 - p]; const lo = Cpu.lowO(X, p), lp = Cpu.lowP(X, p); let s = -cost * Cpu.W.uc, dm = 0, sf = 0;
    for (const o of parseFx(fx).acts) {
      if (o.a === 'dmg') dm += o.n; if (o.a === 'self') sf += o.n;
      if (o.a === 'disdmg') { const k = Math.min(o.n, P.hand.length); dm += k; s += Cpu.W.disdmg * k * lo; continue; }
      if (o.a === 'tstage') { s -= P.stage.map(c => Cpu.worth(X.d(c)) - (c.rest ? 0.5 : 0)).sort((a, b) => a - b).slice(0, o.n).reduce((t, v) => t + v, 0); continue; }
      if (o.a === 'attr' || o.a === 'num') { s += (Cpu.modPlan(X, p, o.a)?.g || 0) - Cpu.W.um; continue; }
      if (o.a === 'heal' && Cpu.noheal(X, p)) continue; if (o.a === 'untap') { s += Math.max(...P.stage.filter(c => c.rest).map(c => Cpu.worth(X.d(c))), 0) - Cpu.W.ut; continue; }
      s += (Cpu.W[o.a] || 0) * o.n * (o.a === 'dmg' ? lo : o.a === 'self' || o.a === 'heal' ? lp : 1);
    }
    if (dm >= O.life && dm) return P.life > sf ? 1000 : 1; if (sf >= P.life) return -99; return s;
  },
  main(X, p, lv) {
    const L = [], P = X.P[p], nz = lv ? 0 : 4, add = (a, v) => L.push([a, v + (nz ? (Math.random() - 0.5) * nz : 0)]), b = Cpu.bestSet(X, p); if (b.s) add(b.s, b.v);
    for (const c of P.stage) if (!X.canUse(p, c.u)) { const e = X.effOf(c), g = X.d(c).t === 'G'; add({ a: 'use', s: c.u }, g ? (P.hand.some(h => !X.val(h).x) ? 40 : -9) : Cpu.useScore(X, p, e.fx, e.cost)); }
    if (!X.canKishi(p)) add({ a: 'kishi' }, Cpu.useScore(X, p, X.kEff(p).fx, 0) - (/untap|take/.test(X.kEff(p).fx) ? Cpu.W.kk : 0));
    L.sort((a, b) => b[1] - a[1]); return L.length && L[0][1] > Cpu.W.end ? L[0][0] : { a: 'end' };
  },
  pick(X, r, lv = 1) {
    const { p } = r; if (r.act === 'main') return Cpu.main(X, p, lv);
    if (r.act === 'choice' && /何枚捨て/.test(r.text)) return { v: r.opts[r.opts.length - 1].v };
    if (r.act === 'choice') { const c = X.find(p, 'hand', r.us[0]), pl = c && Cpu.modPlan(X, p, 'num'); return { v: pl && pl.u === c.u && r.opts.some(o => o.v === pl.v) ? pl.v : r.opts[0].v }; }
    const P = X.P[p], O = X.P[1 - p], Z = { hand: P.hand, ene: P.ene, oene: O.ene, stage: P.stage, ostage: O.stage, trash: X.trash }[r.from], cs = r.us.map(u => Z.find(c => c.u === u)), best = f => ({ u: cs.slice().sort((a, b) => f(b) - f(a)).slice(0, r.n).map(c => c.u) });
    if (/属性を変える|数字を変える/.test(r.text)) { const pl = Cpu.modPlan(X, p, /属性/.test(r.text) ? 'attr' : 'num'); return { u: [pl && r.us.includes(pl.u) ? pl.u : r.us[0]] }; }
    if (r.from === 'hand') return /共鳴召喚する/.test(r.text) ? best(c => (X.val(c).x ? -9 : Cpu.worth(X.d(c)) * Cpu.W.ps - Cpu.keep(X, p, c) * Cpu.W.pk)) : best(c => -Cpu.keep(X, p, c));
    if (r.from === 'stage') return /捨て札にする/.test(r.text) ? best(c => -Cpu.worth(X.d(c)) + (c.rest ? 0.5 : 0)) : best(c => Cpu.worth(X.d(c)));
    return r.from === 'ostage' ? best(c => Cpu.worth(X.d(c))) : { u: r.us.slice(0, r.n) };
  },
  /* 先読み（card/c-look.js）に渡すもの */
  look: {
    n: 250, min: 6, z: 1, max: 14,
    /* 見えていないカード（山札と相手の手札）を混ぜて配り直す */
    deal(g, p, rnd) { g.rnd = rnd; const O = g.P[1 - p], pool = [...g.deck, ...O.hand.map(c => g.clean(c))]; g.shuffle(pool); O.hand = O.hand.map(() => pool.pop()); g.deck = pool; },
    fit: (g, r, a) => (g.valid(r, a) ? a : Cpu.pick(g, r, 1)),
    value: (g, p) => (g.winner === p ? 1 : g.winner === 2 ? 0.5 : 0),
    /* 試す手：ふだんの手を先頭に、点の高い役を種類ごとに3つまで・使える効果・ターン終了。カードを選ぶ場面は、1枚だけ入れかえた選び方 */
    cands(X, r) {
      const h = Cpu.pick(X, r, 1), p = r.p, L = [h], seen = new Set(), all = [...X.P.flatMap(P => [...P.hand, ...P.stage, ...P.ene]), ...X.trash];
      if (r.act === 'choice') return [h, ...r.opts.filter(o => o.v !== h.v).map(o => ({ v: o.v }))];
      const nm = u => { const c = all.find(c => c.u === u); return c ? c.id + (c.ma || '') + (c.mn || '') + (c.rest ? 1 : 0) : u; }, key = a => (a.a || '') + (a.s ? nm(a.s) : '') + (a.u || []).map(nm).sort().join(), add = a => { const k = key(a); if (!seen.has(k)) { seen.add(k); L.push(a); } }; seen.add(key(h));
      if (r.act === 'main') {
        for (const c of X.P[p].stage) if (!X.canUse(p, c.u)) add({ a: 'use', s: c.u }); if (!X.canKishi(p)) add({ a: 'kishi' }); add({ a: 'end' });
        const S = [], n = {}; Cpu.sets(X, p, (H, m, a, q) => S.push([q, H, m, a])); S.sort((a, b) => b[0] - a[0]); for (const [, H, m, a] of S) if ((n[a] = (n[a] || 0) + 1) <= 3) add(Cpu.ansOf(H, m, a));
      } else if (r.n === 1) r.us.forEach(u => add({ u: [u] })); else for (const a of h.u) for (const b of r.us) if (!h.u.includes(b)) add({ u: h.u.map(x => (x === a ? b : x)) });
      return L.slice(0, Cpu.look.max);
    },
  },
};
