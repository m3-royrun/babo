/* まべるーむ — cpu.js：CPU の判断。見えている情報（自分の手札・盤面）だけで選ぶ */
const Cpu = {
  fxv(G, d) { // 効果のうれしさ（だいたいの見つもり）
    let v = 0; for (const f of parseFx(d.fx)) { if (f.ty === 'kw') { v += { UNIQUE: 0, ONSL: 1.6, ASSAULT: 1.4, AIR: 1.6, DOUBLE: 1.4, BLOCK: 0.8 }[f.a] ?? 0.5; continue; } for (const k of f.steps) v += ({ draw: 0.7, prune: 1.2, ret: 1.2, mvs: 0.8, pow: 0.5, sum: 0.9, sumre: 0.9, point: 3, rec: 0.6, spow: 0.5, srng: 0.4 }[k.a] || 0.2) * (f.t === 'call' || f.t === 'enter' ? 1 : 0.6); } return Math.min(3.5, v);
  },
  val(G, p, l) { const s = G.at(p, l); return !s ? 0 : s.set ? 0.5 : G.pw(p, l) / 1500 + Math.min(3, G.rg(p, l)) * 0.5 + Cpu.fxv(G, G.d(s.c)) * 0.5; },
  keep(G, p, c) { const d = G.d(c); return d.pow / 2000 + d.rg * 0.35 + Cpu.fxv(G, d) * 0.6 - Math.max(0, d.cost - 3) * 0.35 + (G.hkw(c, 'COUNTER') ? 0.4 : 0); },
  /* 場所 l にいると、届く相手の場所の数で、うれしさが変わる */
  reach(r, l) { return BT.filter(m => distOf(l, m) <= r).length; },
  place(G, p, rg, pw, l) { if (!isB(l)) return -0.6; const O = G.P[1 - p], n = BT.filter(m => distOf(l, m) <= rg).reduce((t, m) => t + (!O.line[m] ? 1.3 : G.pw(1 - p, m) < pw ? 0.8 : 0.1), 0); return Math.min(2.4, n) + (l === 0 ? 0.25 : 0); },
  atk(G, p, o) {
    const q = 1 - p, s = G.at(p, o.l), t = G.at(q, o.l2), n = G.kw(p, o.l, 'ONSL') ? 2 : 1, tl = G.P[p].tl, pt = tl + n >= WIN_N ? 99 : 2.6 * n + tl * 0.15; if (!t || o.air) return pt;
    const a = G.pw(p, o.l), b = G.pw(q, o.l2), v = Cpu.val(G, q, o.l2), m = Cpu.val(G, p, o.l); return a > b ? 0.7 + v * 0.55 + (G.kw(p, o.l, 'ASSAULT') ? pt : 0) : a === b ? (G.kw(p, o.l, 'QUICK') ? 0.7 + v * 0.5 : (v - m) * 0.7) : -3;
  },
  use(G, p, c, i) { const f = parseFx(G.d(c).fx)[i], q = 1 - p; let v = 0; for (const k of f?.steps || []) { const F = parseF(k.f); if (['prune', 'ret', 'mvs', 'hand'].includes(k.a) && F.o) v += Math.max(0, ...G.field(q, F, { p, c }).map(l => Cpu.val(G, q, l))); else if (k.a === 'pow') v += G.bt ? 1.2 : F.o && /^-/.test(k.n) ? 0.5 : 0; else if (['draw', 'sum', 'sumre', 'selfin', 'rec', 'point', 'setdeck'].includes(k.a)) v += 1; else if (['disc', 'selfdisc', 'ret', 'prune'].includes(k.a)) v -= 0.6; else if (k.a === 'gives' || k.a === 'mvself') v -= 0.4; } return v; },
  pick(G, r, level = 1) {
    const { p, act, opts } = r, q = 1 - p, P = G.P[p], no = opts.findIndex(o => o.k === 'no'), loose = () => (level ? 0 : (Math.random() - 0.5) * 4);
    const best = (f, min = -1e9) => { let b = no, bv = min; opts.forEach((o, i) => { if (['no', 'man'].includes(o.k)) return; const v = f(o) + loose(); if (v > bv) { bv = v; b = i; } }); return b < 0 ? 0 : b; };
    switch (act) {
      case 'mulligan': { const low = P.hand.filter(c => G.d(c).cost <= 3).length; if (r.sel?.length >= 2 || low >= 3) return opts.findIndex(o => o.k === 'yes'); const i = opts.findIndex(o => o.k === 'hand' && G.d(o.c).cost > 3); return i >= 0 ? i : opts.findIndex(o => o.k === 'yes'); }
      case 'main': case 'counter': {
        const key = act + G.round; Cpu.cnt = Cpu.key === key ? Cpu.cnt + 1 : 0; Cpu.key = key; if (Cpu.cnt > 30) return no; const empty = BT.filter(l => !P.line[l]).length, B = G.bt;
        const bad = B && B.p === q && G.at(q, B.l) ? (!B.t || B.air ? 3 + (G.P[q].tl >= WIN_N - 1 ? 50 : 0) : G.pw(q, B.l) >= G.pw(p, B.l2) ? Cpu.val(G, p, B.l2) : 0) : 0;
        return best(o => {
          if (o.k === 'block') { const a = G.pw(q, B.l), b = G.pw(p, o.l), v = Cpu.val(G, p, o.l); return bad * 0.8 + (b > a ? 1.5 : b === a ? Cpu.val(G, q, B.l) - v : -v); }
          if (o.k === 'skill') return Cpu.use(G, p, o.c, o.i) - 0.5; const d = o.c && G.d(o.c);
          if (o.k === 'dep') return P.hand.length > 1 ? 1.9 - Cpu.keep(G, p, o.c) * 0.5 : 0.6 - Cpu.keep(G, p, o.c) * 0.3;
          if (o.k === 'mv') return isB(o.l2) ? Cpu.place(G, p, G.rg(p, o.l), G.pw(p, o.l), o.l2) - 0.4 : -1;
          let price = 0; if (d.cost > 3) { const L = FLD.filter(l => P.line[l]).map(l => Cpu.val(G, p, l)).sort((a, b) => a - b); price = L.slice(0, Math.max(1, Math.round(d.cost / 2))).reduce((a, b) => a + b, 0) * 0.75; }
          const fill = isB(o.l) && !P.line[o.l] ? 0.8 : 0; return d.pow / 1500 + Cpu.fxv(G, d) * 0.7 + Cpu.place(G, p, d.rg, d.pow, o.l) + fill - price - (d.cost > 3 && empty > 2 ? 1.2 : 0) + (B && !B.t && o.l === B.l2 ? bad : 0);
        }, 0.3);
      }
      case 'adj': { // いちばんよい並びに近づける入れ替えだけ行う
        if ((Cpu.an = Cpu.ak === G.round ? Cpu.an + 1 : 0) > 5) { Cpu.ak = G.round; return no; } Cpu.ak = G.round;
        const S = L => L.reduce((t, s, l) => t + (s ? Cpu.place(G, p, s.r, s.w, l) : 0), 0), L0 = BT.map(l => (G.ch(p, l) ? { r: G.rg(p, l), w: G.pw(p, l) } : null)), b0 = S(L0);
        return best(o => { const L = L0.slice(); [L[o.l], L[o.l2]] = [L[o.l2], L[o.l]]; return S(L) - b0; }, 0.4);
      }
      case 'cost': return best(o => 5 - Cpu.val(G, p, o.l));
      case 'act': return best(o => Cpu.atk(G, p, o), no >= 0 ? 0 : -1e9);
      case 'spot': return best(o => Cpu.place(G, p, r.ent ? G.db[r.ent].rg : 1, r.ent ? G.db[r.ent].pow : 1000, o.l));
      case 'tgt': return best(o => { const v = Cpu.val(G, o.p, o.l), b = r.bad || '', hurt = b === 'kill' || b === 'weak' || b.startsWith('dmg'); return o.p === q ? (hurt ? v + (b.startsWith('dmg') && G.pw(q, o.l) <= +b.slice(3) ? 3 : 0) : -v) : hurt ? -v + (no >= 0 ? 1.4 : 0) : v + (G.bt && o.l === (G.bt.p === p ? G.bt.l : G.bt.l2) ? 3 : 0); }, no >= 0 ? 0 : -1e9);
      case 'card': return best(o => (['disc', 'sethand'].includes(r.bad) ? 2.6 - Cpu.keep(G, p, o.c) : Cpu.keep(G, p, o.c) + 1), no >= 0 ? 0 : -1e9);
      case 'yn': return 0;
    }
    return Math.max(0, opts.findIndex(o => !['no', 'man'].includes(o.k)));
  },
};
if (typeof module !== 'undefined') module.exports = { Cpu };
