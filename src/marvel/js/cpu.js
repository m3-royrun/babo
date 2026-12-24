/* まべるーむ — cpu.js：CPU の判断。見えている情報（自分の手札・盤面）だけで選ぶ */
const Cpu = {
  fxv(G, d) { // 効果のうれしさ（だいたいの見つもり）
    let v = 0; for (const f of parseFx(d.fx)) { if (f.ty === 'kw') { v += { UNIQUE: 0, ONSL: 1.6, ASSAULT: 1.4, AIR: 1.6, DOUBLE: 1.4, BLOCK: 0.8 }[f.a] ?? 0.5; continue; } for (const k of f.steps) v += ({ draw: 0.7, prune: 1.2, ret: 1.2, mvs: 0.8, selfin: 0.7, sumvo: 0.9, look: 0.7, more: 1, attof: 1.2, bot: 1, setdeck: 0.5, skwDOUBLE: 1, pow: 0.5, sum: 0.9, sumre: 0.9, point: 3, rec: 0.6, spow: 0.5, srng: 0.4 }[k.a] || 0.2) * (f.t === 'call' || f.t === 'enter' ? 1 : 0.6); } return Math.min(3.5, v);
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
/* 起動のうれしさ。GAIN・COST は動きごとの点（表にないものは0）。相手のキャラをどかす動きは、いちばんよい相手の点 */
  GAIN: { draw: 1, sum: 1.2, sumre: 1.2, sumvo: 1.2, sumor: 1.2, selfin: 1.6, rec: 0.9, recvo: 0.9, point: 4, setdeck: 0.8, setre: 0.7, setme: 0.5, look: 1, lookput: 1.2, itput: 1.2, ithand: 0.6, attre: 0.5, atthd: 0.2, atthdto: 0.2, atthdit: 0.2, attof: 1.5, attor: 0.5, swh: 0.6, swf: 0.5, swup: 0.9, swre: 0.6, swhd: 0.6, flip: 0.8, mvx: 0.2, more: 1.5, gain: 0.8, react: 0.5, oretset: 0.6, oprset: 0.6, osetdeck: -0.3, topvo: 0.2, topre: 0.3, revh: 0, sort: 0.6, oprune: 1 },
  COST: { disc: 0.7, phd: 0.8, selfdisc: 0.5, bothd: 0.6, pself: 0.4, bself: 0.5, tself: 0.1, pgr: 0.15, mill: 0.05, gives: 0.4, mvself: 0.4, noatk: 0.5, snoatk: 0.5, skipb: 4, punun: 0.3, selfo: 0.2 },
  use(G, p, c, i) {
    const f = G.fxs(c)[i], q = 1 - p, x = { p, c }, me = G.find(c), mine = me && !me.un ? Cpu.val(G, p, me.l) : 0.3; let v = 0;
    for (const k of f?.steps || []) {
      const F = parseF(k.f), n = Math.max(1, F.a ? 3 : F.n || (['disc', 'draw', 'oretset'].includes(k.a) ? +k.n || 1 : 1));
      if (F.o && ['prune', 'ret', 'mvs', 'hand', 'bot', 'cover'].includes(k.a)) v += Math.max(0, ...G.field(q, F, x).map(l => Cpu.val(G, q, l)));
      else if (['prune', 'ret', 'cover', 'bot'].includes(k.a)) { if (F.me) v -= mine; else if (!F.it && !F.host) { const L = G.field(p, F, x).map(l => Cpu.val(G, p, l)).sort((a, b) => a - b).slice(0, n); v -= L.reduce((a, b) => a + b, 0) * 0.9; } }
      else if (k.a === 'hand') v -= F.t ? -0.4 : 0.8; else if (k.a === 'pow' || k.a === 'rng') v += /^-/.test(k.n) ? (F.me ? -0.2 : 0.7) : G.bt ? 1.2 : k.a === 'rng' ? 0.6 : 0.4; else if (/^kw/.test(k.a)) v += 0.8;
      else if (k.a === 'attach') v += me && !me.un ? 0.5 - mine : 0.3; else v += (Cpu.GAIN[k.a] || 0) * Math.min(3, n) - (Cpu.COST[k.a] || 0) * n;
    } return v;
  },
  pick(G, r, level = 1) { return G.pure(() => Cpu.pick1(G, r, level)); },
  pick1(G, r, level) {
    const { p, act, opts } = r, q = 1 - p, P = G.P[p], no = opts.findIndex(o => o.k === 'no'), loose = () => (level ? 0 : (Math.random() - 0.5) * 4);
    const best = (f, min = -1e9) => { let b = no, bv = min; const S = (Cpu.pts = []); opts.forEach((o, i) => { if (['no', 'man'].includes(o.k)) return; const v = f(o) + loose(); S[i] = v; if (v > bv) { bv = v; b = i; } }); return b < 0 ? 0 : b; };
    switch (act) {
      case 'mulligan': { const low = P.hand.filter(c => G.d(c).cost <= 3).length; if (r.sel?.length >= 2 || low >= 3) return opts.findIndex(o => o.k === 'yes'); const i = opts.findIndex(o => o.k === 'hand' && G.d(o.c).cost > 3); return i >= 0 ? i : opts.findIndex(o => o.k === 'yes'); }
      case 'main': case 'counter': {
        const key = act + G.round; const X = (G.cx ||= {}); X.cnt = X.key === key ? X.cnt + 1 : 0; X.key = key; if (X.cnt > 30) return no; const empty = BT.filter(l => !P.line[l]).length, B = G.bt;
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
        const X = (G.cx ||= {}); X.an = X.ak === G.round ? X.an + 1 : 0; X.ak = G.round; if (X.an > 5) return no;
        const S = L => L.reduce((t, s, l) => t + (s ? Cpu.place(G, p, s.r, s.w, l) : 0), 0), L0 = BT.map(l => (G.ch(p, l) ? { r: G.rg(p, l), w: G.pw(p, l) } : null)), b0 = S(L0);
        return best(o => { const L = L0.slice(); [L[o.l], L[o.l2]] = [L[o.l2], L[o.l]]; return S(L) - b0; }, 0.4);
      }
      case 'cost': return best(o => 5 - Cpu.val(G, p, o.l));
      case 'act': return best(o => Cpu.atk(G, p, o), no >= 0 ? 0 : -1e9);
      case 'spot': return best(o => Cpu.place(G, p, r.ent ? G.db[r.ent].rg : 1, r.ent ? G.db[r.ent].pow : 1000, o.l));
      case 'tgt': return best(o => { const v = Cpu.val(G, o.p, o.l), b = r.bad || '', hurt = b === 'kill' || b === 'weak' || b.startsWith('dmg'); return o.p === q ? (hurt ? v + (b.startsWith('dmg') && G.pw(q, o.l) <= +b.slice(3) ? 3 : 0) : -v) : hurt ? -v + (no >= 0 ? 1.4 : 0) : v + (G.bt && o.l === (G.bt.p === p ? G.bt.l : G.bt.l2) ? 3 : 0); }, no >= 0 ? 0 : -1e9);
      case 'card': return best(o => (['disc', 'sethand', 'phd', 'bothd', 'atthd', 'atthdto', 'atthdit'].includes(r.bad) ? 2.6 - Cpu.keep(G, p, o.c) : ['pgr', 'botre', 'setre'].includes(r.bad) ? 2.2 - Cpu.keep(G, p, o.c) * 0.3 : Cpu.keep(G, p, o.c) + 1), no >= 0 ? 0 : -1e9);
      case 'yn': return 0;
    }
    return Math.max(0, opts.findIndex(o => !['no', 'man'].includes(o.k)));
  },
  /* 先読み（card/c-look.js）に渡すもの */
  look: {
    n: 400, min: 4, z: 1, max: 12, acts: ['main', 'act', 'counter', 'adj'],
    /* 見えていないカード（2人のデッキ、相手の手札とセットカード）を、持ち主ごとに混ぜて配り直す */
    deal(g, p, rnd) {
      const mix = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
      for (const s of [0, 1]) {
        const P = g.P[s], opp = s !== p, S = opp ? P.line.filter(z => z && z.set && !z.un.length && z.c.o === s) : [], pool = mix([...P.deck, ...(opp ? P.hand.filter(c => c.o === s) : []), ...S.map(z => z.c)]);
        if (opp) { P.hand = P.hand.map(c => (c.o === s ? pool.pop() : c)); S.forEach(z => (z.c = pool.pop())); } P.deck = pool;
      }
    },
    key: (X, r, o) => (o.k === 'no' ? 'no' : [o.k, o.k === 'play' || o.k === 'dep' || o.k === 'skill' ? noOf(o.c.id) : '', o.i, o.l, o.l2, o.air].join()),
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
