/* にじるーむ — cpu.js：CPU の判断。見えている情報（自分の手札・盤面・表のカラーカード）だけで選ぶ */
const Cpu = {
  /* 点の付け方。自己対戦で少しずつ変えて、前より勝てた値だけを残す（tools/cpu-train/README.md）
   * f_…＝効果のうれしさ / v…＝場のライバーの価値 / k…＝手札に残す度合い / p…＝出すか / e…＝イベント / a…＝攻撃 / c…＝カラーコール / b…＝ブロック
   * cu＝残っている色だけを数える度合い / mj＝コールを「加わるとふえる枚数」で見る度合い（どちらも 0 で前の考え方） */
  W: { f_draw: 1.039, f_look: 0.719, f_sum: 1.002, f_sumlog: 0.992, f_sumdeck: 1.049, f_looksum: 1.048, f_sp: 1.41, f_sumit: 0.283, f_useit: 0.33, f_pkhand: 1.009, f_pksum: 0.868, f_pkset: 0.532, f_sumhs: 0.807, f_sumset: 1.239, f_sumdead: 1.571, f_find: 1.186, f_oyoko: 1.093, f_log: 1.204, f_hand: 0.998, f_bottom: 0.694, f_tate: 0.647, f_flip: 0.307, f_rec: 0.354, f_etc: 0.257, f_blk: 0.451, f_st: 0.277, f_en: 0.826, f_ot: 0.566, f_max: 1.878,
    vp: 1.251, vc: 0.82, vb: 0.388, ke: 0.197, kp: 3.256, kc: 0.317, kb: 0.286, kl: 0.464, kd: 0.16, eg: 0.894, epw: 1.221, epm: 1.055, edu: 1.149, erv: 0.323, sk: 0.336, pc: 0.179, pk: -0.033, ps: 5.196, us: 1.013, up: 0.663, ue: 0.407, pp: 2.742, pcl: 0.908, pb: 0.704, pf: 0.557, mt: 0.182, ch: 7.673, cl: 2.115, cy: 0.488,
    ab: 0.653, av: 0.429, ap: 0.276, ae: 0.73, bh: 0.856, cb: 0.974, cn: 0.265, c0: 0.156, cc: 0.035, bw: 0.604, bq: 0.524, bn: 0.203, bt: 0.564, bm: 0.095, cu: 1.5, mj: 0.4 },
  BN: new WeakMap(),
  bonus(G, d) { let v = Cpu.BN.get(d); if (v === undefined) Cpu.BN.set(d, (v = Cpu.bonus0(G, d))); return v; },
  bonus0(G, d) { // 効果のうれしさ（だいたいの見つもり）
    let v = 0;
    for (const f of parseFx(d.fx)) {
      if (!f.t) { v += f.a === 'BLOCK' ? Cpu.W.f_blk : Cpu.W.f_st; continue; }
      for (const k of f.steps) v += (Cpu.W['f_' + k.a] ?? Cpu.W.f_etc) * (f.t === 'enter' ? Cpu.W.f_en : Cpu.W.f_ot);
    }
    return Math.min(Cpu.W.f_max, v);
  },
  /* 色の数の値打ち：まだ残っている相手のカラーカードに当たる色だけを数える（残りが少ないほど、残っている色を持つことが大事）。raw … 見きわめ（net.js）に入れる時は、ただの色の数 */
  ncl(G, p, cl, raw) { const n = cl.length, u = Cpu.W.cu; if (raw || !u) return n; const L = G.P[1 - p].col.filter(Boolean); return L.length ? n + u * ((7 * L.filter(z => cl.includes(z.c)).length) / L.length - n) : n; },
  val(G, p, l, raw) { const s = G.P[p].line[l], d = G.d(s.c); return (G.pw(p, l) / 10000) * Cpu.W.vp + Cpu.ncl(G, p, d.cl, raw) * Cpu.W.vc + Cpu.bonus(G, d) * Cpu.W.vb; }, // 場のライバーの価値
  keep(G, p, c, raw) { // 手札に残したい度合い
    const d = G.d(c), P = G.P[p]; if (d.k !== 'L') return parseFx(d.fx).length ? Cpu.W.ke : 0.3;
    const W = Cpu.W; return (d.pow / 10000) * W.kp + Cpu.ncl(G, p, d.cl, raw) * W.kc + Cpu.bonus(G, d) * W.kb - Math.max(0, d.cost - 5) * W.kl - P.hand.filter(x => sameNo(x.id, c.id)).length * W.kd;
  },
  call(G, p, cols) { // カラーコールの当たりやすさと、いちばんよいねらい
    const O = G.P[1 - p], L = O.col.map((z, i) => ({ z, i })).filter(x => x.z), hid = L.filter(x => !x.z.up), up = L.find(x => x.z.up && cols.includes(x.z.c)); if (up) return { r: 1, i: up.i };
    const unk = hid.filter(x => cols.includes(x.z.c)).length; // 裏の色は「まだ出ていない色」の数だけで見る（どこにあるかは見ない）
    return hid.length ? { r: unk / hid.length, i: hid[0].i } : { r: 0, i: L[0]?.i ?? 0 };
  },
  /* カラーコールの順番：残りのライバー全員の色を見て、にじエリアへ送れる枚数の平均がいちばん多くなる順を、全部の順番から計算する。
   * 外れても表になった色はあとのライバーが確実に取れるので、ねらいの広いライバーは最後に、色がほかと重なるライバーは先になりやすい。
   * cs＝ライバーごとの色、hid＝裏にある色（どこにあるかは見ない）、up＝表の色（どれも7ビットの数）。v＝見こめる枚数、i＝先にコールするライバー、c＝ねらう表の色（0は裏） */
  bits: cols => [...cols].reduce((t, c) => t | (1 << COLS7.indexOf(c)), 0),
  PM: new Map(),
  plan(cs, hid, up) {
    if (!(hid | up)) return { v: Cpu.WIN, i: 0, c: 0 }; if (!cs.length) return { v: 0, i: 0, c: 0 };
    const key = cs.join() + '/' + hid + '/' + up, m = Cpu.PM.get(key); if (m) return m;
    let b = { v: -1, i: 0, c: 0 }; const n = [0, 1, 2, 3, 4, 5, 6].filter(k => hid & (1 << k)), put = (v, i, c) => { if (v > b.v + 1e-9) b = { v, i, c }; };
    cs.forEach((x, i) => {
      if (cs.indexOf(x) < i) return; const R = cs.filter((_, j) => j !== i);
      for (let k = 1; k < 128; k <<= 1) if (x & up & k) put(1 + Cpu.plan(R, hid, up ^ k).v, i, k);
      if (n.length) put(n.reduce((t, k) => { const z = 1 << k; return t + (x & z ? 1 + Cpu.plan(R, hid ^ z, up).v : Cpu.plan(R, hid ^ z, up | z).v); }, 0) / n.length, i, 0);
    });
    if (Cpu.PM.size > 60000) Cpu.PM.clear(); Cpu.PM.set(key, b); return b;
  },
  WIN: 50, // 7色そろう（勝ち）うれしさ。枚数に足す
  colSt(G, p) { let hid = 0, up = 0; for (const z of G.P[1 - p].col) if (z) { if (z.up) up |= Cpu.bits(z.c); else hid |= Cpu.bits(z.c); } return [hid, up]; },
  first(G, p, L) { const cs = L.map(l => Cpu.bits(G.colors(p, l))), r = Cpu.plan(cs, ...Cpu.colSt(G, p)); return L[r.i]; }, // L のライバーがみんなコールするなら、だれからか
  aim(G, p, r) { // どのカラーカードをねらうか。表の色が何枚か取れる時は、あとのライバーが取れない色から
    const U = r.opts.map((o, i) => ({ o, i })).filter(x => x.o.up && (r.cols || '').includes(x.o.v)); if (!U.length) return r.opts.findIndex(o => o.k === 'color' && !o.up); if (U.length < 2 || G.turn !== p) return U[0].i;
    const cs = G.P[p].line.map((s, l) => (s && !s.yoko && !s.tmp.nocall ? Cpu.bits(G.colors(p, l)) : -1)).filter(x => x >= 0), [hid, up] = Cpu.colSt(G, p); let b = U[0].i, bv = -1;
    for (const { o, i } of U) { const v = Cpu.plan(cs, hid, up & ~Cpu.bits(o.v)).v; if (v > bv + 1e-9) { bv = v; b = i; } } return b;
  },
  evt(G, p, d) { // イベント・起動の使いどき
    let v = 0; const q = 1 - p;
    for (const f of parseFx(d.fx)) {
      if (f.t !== 'use' && f.t !== 'main' && f.t !== 'enter') continue; if (!f.conds.every(k => G.cond(k, { p, c: { u: -1, id: d.id } }))) continue;
      for (const k of f.steps) {
        const F = parseF(k.f), opp = F.o || k.f === 'a' || F.a, tg = opp ? G.field(q, F, { p, c: { u: -1, id: d.id } }) : [];
        if (['log', 'hand', 'bottom', 'set'].includes(k.a) && opp) { const a = tg.map(l => Cpu.val(G, q, l)); v += F.a ? a.reduce((x, y) => x + y, 0) - (F.o ? 0 : G.P[p].line.reduce((t, s, l) => t + (s ? Cpu.val(G, p, l) : 0), 0)) : Math.max(0, ...a); }
        else if (k.a === 'pow' && +k.n < 0) v += tg.length ? Cpu.W.epm : 0; else if (k.a === 'pow') v += G.P[p].line.some(s => s && !s.yoko) && G.P[q].line.some(s => s && s.yoko) && G.round > 1 ? Cpu.W.epw : 0;
        else if (['draw', 'drawto', 'look', 'flip', 'oflip', 'mill', 'sum', 'sumlog', 'sumdeck', 'looksum', 'rec', 'sp', 'tate', 'yoko', 'nostand', 'sumit', 'useit', 'pkhand', 'pksum', 'pkset', 'find', 'sumset', 'sumhs', 'sumeach'].includes(k.a)) v += Cpu.W.eg; else if (k.a === 'duel') v += G.P[q].line.some(Boolean) ? Cpu.W.edu : 0; else if (k.a === 'reveal') v += Cpu.W.erv;
      }
    }
    return v;
  },
  pick(G, r, level = 1) { return G.pure(() => Cpu.pick1(G, r, level)); },
  pick1(G, r, level) {
    const { p, act, opts } = r, W = Cpu.W, q = 1 - p, P = G.P[p], no = opts.findIndex(o => o.k === 'no'), loose = () => (level ? 0 : (Math.random() - 0.5) * 4);
    const best = (f, min = -1e9) => { let b = no, bv = min; const S = (Cpu.pts = []); opts.forEach((o, i) => { if (['no', 'man'].includes(o.k)) return; const v = f(o) + loose(); S[i] = v; if (v > bv) { bv = v; b = i; } }); return b < 0 ? 0 : b; };
    switch (act) {
      case 'mulligan': return P.hand.filter(c => G.d(c).k === 'L' && G.d(c).cost <= 3).length < 2 ? 1 : 0;
      case 'main': {
        const X = (G.cx ||= {}), n = (X.cnt = X.key === G.round ? X.cnt + 1 : 0); X.key = G.round; if (n > 25) return no; // 同じターンに選びすぎない（試合ごとに数える。先読みの写しにも引きつぐ）
        const full = !P.line.includes(null), KP = P.hand.map(c => [c, Cpu.keep(G, p, c)]).sort((a, b) => a[1] - b[1]);
        return best(o => {
          const d = G.d(o.c); if (o.k === 'skill') return W.sk + Cpu.evt(G, p, d); const rest = KP.filter(x => x[0] !== o.c).slice(0, o.pay).map(x => x[1]), short = o.pay - rest.length, price = rest.reduce((t, v) => t + W.pc + Math.max(0, v) * W.pk, 0) + short * W.ps;
          if (o.k === 'use') return d.k === 'S' ? (P.stage ? -1 : W.us - price * W.up) : Cpu.evt(G, p, d) - W.ue - price;
          return (d.pow / 10000) * W.pp + Cpu.ncl(G, p, d.cl) * W.pcl + Cpu.bonus(G, d) * W.pb - price - (full ? Cpu.val(G, p, o.l) + W.pf : 0);
        }, W.mt);
      }
      case 'cost': return best(o => (o.k === 'yes' ? 99 : o.k === 'hand' ? W.ch - Cpu.keep(G, p, o.c) : W.cl - Cpu.val(G, p, o.l) + (P.line[o.l].yoko ? W.cy : 0)));
      case 'act': {
        const O = G.P[q], danger = P.niji.length >= 5;
        const cl = W.mj ? [...new Set(opts.filter(o => o.k === 'call').map(o => o.l))] : [], cb = cl.map(l => Cpu.bits(G.colors(p, l))), st = W.mj ? Cpu.colSt(G, p) : 0, all = W.mj ? Cpu.plan(cb, ...st).v : 0;
        const gain = l => all - Cpu.plan(cb.filter((_, i) => cl[i] !== l), ...st).v; // このライバーがコールに加わると、このターンに取れる枚数がどれだけふえるか
        const b = best(o => {
          const mine = Cpu.val(G, p, o.l), blk = G.stat(p, o.l, 'BLOCK') && (danger || P.niji.length >= 4) ? W.bh : 0;
          if (o.k === 'atk') { const a = G.pw(p, o.l), b = G.pw(q, o.l2), v = Cpu.val(G, q, o.l2); return (a > b ? W.ab + v * W.av - (a / 10000) * W.ap : a === b ? (v - mine) * W.ae : -3) - blk; }
          const c = Cpu.call(G, p, G.colors(p, o.l)), left = 7 - O.niji.length; return (W.mj ? W.mj * gain(o.l) + (1 - W.mj) * c.r : c.r) * (left === 1 && !W.mj ? 50 : W.cb + O.niji.length * W.cn) + W.c0 - blk - G.colors(p, o.l).length * W.cc;
        }, 0);
        if (!level || opts[b].k !== 'call') return b; // コールするなら、コールする気のあるライバー（攻撃や見送りのほうがよくない人）の中で、いちばんよい順に
        const S = Cpu.pts, top = {}; opts.forEach((o, i) => { if (S[i] !== undefined && (top[o.l] === undefined || S[i] > S[top[o.l]])) top[o.l] = i; });
        const L = Object.values(top).filter(i => opts[i].k === 'call' && S[i] > 0).sort((x, y) => S[y] - S[x]); if (L.length < 2) return b;
        const l = Cpu.first(G, p, L.map(i => opts[i].l)); return L.find(i => opts[i].l === l);
      }
      case 'color': { const own = opts[0].p === p; if (own) return r.bad === 'flipme' && no >= 0 ? no : 0; return Math.max(0, Cpu.aim(G, p, r)); }
      case 'block': { const a = G.pw(q, r.from), mv = Cpu.val(G, q, r.from), hot = r.to === null ? (P.niji.length >= 6 ? 50 : P.niji.length * W.bn) : Cpu.val(G, p, r.to) * W.bt; return best(o => { const b = G.pw(p, o.l), v = Cpu.val(G, p, o.l); return (b > a ? mv + W.bw : b === a ? mv - v + W.bq : -v) + hot; }, W.bm); }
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
    deep: 2, n: 400, min: 6, z: 1, max: 12, acts: ['main', 'act', 'block', 'set'],
    /* 見えていないカード（2人のデッキ、相手の手札とセットカード）と、裏のカラーカードの色を配り直す */
    deal(g, p, rnd, mix) {
      for (const s of [0, 1]) {
        const P = g.P[s], opp = s !== p, pool = mix([...P.deck, ...(opp ? P.hand : []), ...(opp && P.set ? [P.set] : [])]);
        if (opp) { P.hand = P.hand.map(() => pool.pop()); if (P.set) P.set = pool.pop(); } P.deck = pool;
        const H = P.col.filter(z => z && !z.up), c = mix(H.map(z => z.c)); H.forEach((z, i) => (z.c = c[i]));
      }
    },
    key: (X, r, o) => (o.k === 'no' ? 'no' : r.act === 'main' ? [o.k, noOf(o.c.id), o.i, o.pay, X.P[r.p].line[o.l] ? o.l : ''].join() : r.act === 'set' ? noOf(o.c.id) : [o.k, o.l, o.l2].join()),
    /* 自分だけがログに置かれて相手が残る攻撃と、自分より強い相手への、倒せない攻撃はしない（先読みは、たまたま勝てた回数に引っぱられて選ぶことがあるため） */
    waste: { on: o => o.k === 'atk', bad: (X, g, p, o) => { const t = X.P[1 - p].line[o.l2].c.u, on = (q, u) => g.P[q].line.some(s => s && s.c.u === u); return g.winner !== p && on(1 - p, t) && (!on(p, o.c.u) || X.pw(p, o.l) < X.pw(1 - p, o.l2)); } },
    /* 盤面の見きわめ（net.js）に入れる数。p の側だけを見たもの。項目や並びを変えたら、学習し直す */
    side: 1, // 手番も見る
    feat(G, p) {
      const q = 1 - p, P = G.P[p], O = G.P[q], R = [], cov = new Set(), foe = O.line.map((s, m) => (s ? { w: G.pw(q, m), y: s.yoko, v: Cpu.val(G, q, m, 1) } : null)).filter(Boolean); let yk = 0, bl = 0, bn = 0, lv = 0, up = 0, rem = 0, cv = 0, kill = 0, safe = 0, none = 1;
      P.line.forEach((s, l) => {
        if (!s) return; const d = G.d(s.c), w = G.pw(p, l), c = G.colors(p, l), r = Cpu.call(G, p, c).r, B = G.stat(p, l, 'BLOCK') ? 1 : 0; if (s.yoko) yk++; if (B) bl++; for (const x of c) cov.add(x); bn += Cpu.bonus(G, d); lv += d.cost;
        kill = Math.max(kill, ...foe.map(t => (t.w < w ? t.v : 0)), 0); if (!foe.some(t => t.w >= w)) safe++; none *= 1 - r; R.push([1, w / 1e4, s.yoko ? 1 : 0, c.length / 3, r, B]);
      });
      R.sort((a, b) => b[1] - a[1]); const L = [0, 1, 2, 3, 4].flatMap(i => R[i] || [0, 0, 0, 0, 0, 0]), sum = k => R.reduce((t, x) => t + x[k], 0);
      O.col.forEach(z => { if (!z) return; rem++; if (z.up) up++; if (cov.has(z.c)) cv++; });
      let low = 0, ev = 0, hv = 0, hb = 0, hp = 0; for (const c of P.hand) { const d = G.d(c), x = Cpu.keep(G, p, c, 1); if (d.k !== 'L') ev++; else { if (d.cost <= 3) low++; hp = Math.max(hp, d.pow / 1e4); } hv += x; hb = Math.max(hb, x); }
      return [...stair(O.niji.length, 6), R.length / 5, sum(1), ...L, yk / 5, bl / 2, sum(3) / 3, cov.size / 7, bn / 5, sum(4) / 3, none, lv / 10, kill / 4, safe / 4, up / 3, cv / 7, Math.min(P.hand.length, 9) / 5, low / 4, ev / 3, hv / 8, hb / 4, hp, P.deck.length < 10 ? (10 - P.deck.length) / 10 : 0, P.grave.length / 20, P.stage ? 1 : 0, P.set ? 1 : 0];
    },
  },
};
if (typeof module !== 'undefined') module.exports = { Cpu };
