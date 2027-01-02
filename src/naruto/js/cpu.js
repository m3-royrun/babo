/* ナルトカード — cpu.js：CPUの考え方。pick … ふだんの考え方（手ごとに点をつける。「普通」はこれだけ）／look … 先読み（card/c-look.js）に渡す値（「強い」） */
const Cpu = {
  pts: [],
  /* 場のキャラ1枚の値打ち（リーダーは、アタック1回分） */
  val(G, p, l) { const s = G.at(p, l); if (!s) return 0; if (l === LD) return 2.5; const d = G.d(s.c); return G.dm(p, l) * 1.5 + d.pow * 0.22 + d.hp * 0.14 + (d.k === 'X' ? 1 : 0); },
  cval(d) { return d.dmg * 1.5 + d.pow * 0.22 + d.hp * 0.14 + (d.k === 'X' ? 1.5 : 0); },
  /* パワー+3する意味があるか（3：疾走を得てアタックできる・2：レストの相手をKOできるようになる・1：EXキャラの登場条件の「パワー10以上」になる） */
  boost(G, p, l) {
    const s = G.P[p].line[l], q = 1 - p; if (!s) return 0; const w = G.pw(p, l), ten = w < 10 && w + 3 >= 10, go = G.canAtk(p, l);
    if (ten && !go && !s.rest && G.round > 2 && /pw10>RUSH/.test(G.d(s.c).fx)) return 3;
    if (go && [0, 1, 2, 3, 4].some(m => { const t = G.at(q, m), h = t?.rest && G.hpLeft(q, m); return h && w < h && w + 3 >= h; })) return 2;
    return ten && G.P[p].line.filter(Boolean).length > 1 && ![0, 1, 2, 3, 4].some(m => G.at(p, m) && G.pw(p, m) >= 10) && G.P[p].hand.some(c => /REQ\[c\.q10\]/.test(G.d(c).fx)) ? 1 : 0;
  },
  first(d) { return supOf(d)?.steps.map(k => k.a) || []; },
  /* サポートを使う値打ち。A … いまのアタック */
  sup(G, p, o) {
    const d = G.d(o.c), f = supOf(d), S = Cpu.first(d), q = 1 - p, P = G.P[p], A = G.at0, W = (r, f) => [0, 1, 2, 3, 4].reduce((t, l) => t + (G.at(r, l) && f(r, l) ? Cpu.val(G, r, l) : 0), 0); let v = -0.9 * d.cost;
    if (f.t === 's') return S.includes('lose') && P.life <= 2 ? -99 : v + 3.5 - (S.includes('lose') ? 1.5 : 0);
    if (S.includes('selfsum')) v += Cpu.cval(d) * 0.6;
    if (f.t === 'm') return v + W(q, () => true) - W(p, () => true) - 0.5;
    if (f.t === 'q') return v - 0.4 + (S.includes('dbl') && A?.p === p && A.l2 !== LD && G.pw(p, A.l) < G.hpLeft(q, A.l2) ? 3 : 0);
    if (!A || A.p === p) return -5;
    const at = Cpu.val(G, q, A.l), hit = A.l2 === LD ? (G.dm(q, A.l) >= P.life ? 60 : G.dm(q, A.l) * 1.5) : G.pw(q, A.l) >= G.hpLeft(p, A.l2) ? Cpu.val(G, p, A.l2) : 0, im = G.at(q, A.l).tmp.imm, k = f.steps.find(k => ['ko', 'hand'].includes(k.a));
    if (S.includes('stop')) v += hit; if (S.includes('heal')) v += A.l2 === LD && G.dm(q, A.l) >= P.life ? (G.dm(q, A.l) >= P.life + 2 ? 0 : 60) : 2;
    if (k) { const ok = A.l !== LD && !im && !(parseF(k.f).e && G.d(G.top(q, A.l)).k === 'X'); v += ok ? at * (k.a === 'hand' ? 0.7 : 1) + hit : -3; if (ok && parseF(k.f).n > 1) v += Math.max(0, ...[0, 1, 2, 3, 4].map(l => (l !== A.l && G.at(q, l)?.rest ? Cpu.val(G, q, l) : 0))); }
    return v;
  },
  pick(G, r) {
    const { opts, act, p } = r, q = 1 - p, P = G.P[p], O = G.P[q], no = opts.findIndex(o => o.k === 'no');
    const best = (f, base = -1e9) => { let b = Math.max(0, no), v = no >= 0 ? base : -1e9; Cpu.pts = opts.map((o, i) => { if (o.k === 'no') return base; const x = f(o); if (x > v) { v = x; b = i; } return x; }); return b; };
    switch (act) {
      case 'first': return 1;
      case 'mulligan': return P.hand.filter(c => G.d(c).k === 'C').length >= 2 ? 0 : 1;
      case 'main': {
        const rested = l => !!G.at(q, l)?.rest, n = (G.cnt = G.cnt?.r === G.round ? { r: G.round, n: G.cnt.n + 1 } : { r: G.round, n: 0 }).n; if (n > 30) return no;
        return best(o => {
          const d = G.d(o.c), S = supOf(d);
          if (o.k === 'play') return 3 + Cpu.cval(d) - (S ? 0.8 : 0) - o.l * 0.01;
          if (o.k === 'ex') { const R = G.reqs(o.c), L = [0, 1, 2, 3, 4].filter(l => P.line[l]), big = parseF(R[0].f).q; let pay = L.map(l => Cpu.val(G, p, l) * (P.line[l].rest ? 0.7 : 1)).sort((a, b) => a - b).slice(0, R.length).reduce((a, b) => a + b, 0); if (big) pay = Math.max(pay, 5); return Cpu.cval(d) + (G.has(o.c, 'RUSH') ? d.dmg * 1.3 : 0) + (/sum/.test(d.fx) ? 2.5 : 0) + (/enter:ko/.test(d.fx) ? Math.max(0, ...[0, 1, 2, 3, 4].map(l => Cpu.val(G, q, l))) : 0) - pay; }
          if (o.k === 'atk') {
            const risk = O.sup.length && o.l !== LD ? 0.5 * Math.min(1, O.chk) : 0; if (o.l2 === LD) return G.dm(p, o.l) >= O.life ? 100 : G.dm(p, o.l) * 1.6 - risk - (o.l === LD && P.chk <= 2 && P.seal < G.round ? 1.2 : 0);
            return G.pw(p, o.l) >= G.hpLeft(q, o.l2) ? Cpu.val(G, q, o.l2) * 1.1 + 0.6 - risk : -3;
          }
          if (o.k === 'rec') return (RULE.chakra - P.chk) * 0.75 - 0.6;
          if (o.k === 'set') return !S || S.t === 'm' ? -1 : P.sup.length > 2 ? -0.2 : 1.4 - P.sup.length * 0.3;
          if (o.k === 'use') return Cpu.sup(G, p, o);
          if (o.k === 'skill') {
            if (/draw/.test(d.fx)) return P.deck.length > 3 ? 0.5 : -1; if (/own\[/.test(d.fx)) return 9;
            const a = [0, 1, 2, 3, 4].some(l => Cpu.boost(G, p, l)); return a ? 3.2 : -1;
          }
          return -1;
        }, 0);
      }
      case 'res': return best(o => Cpu.sup(G, p, o), 0.6);
      case 'tgt': return best(o => {
        const v = Cpu.val(G, o.p, o.l), foe = o.p === q, s = G.at(o.p, o.l); if (r.bad === 'req') return -v + (s.rest ? 1 : 0); if (r.bad === 'up') return foe ? -9 - v : (G.at0?.p === p && G.at0.l === o.l ? 9 : 0) + v + (G.canAtk(p, o.l) ? 3 : 0) + (o.l < LD ? Cpu.boost(G, p, o.l) * 12 : 0);
        return foe ? v + (G.at0?.p === q && G.at0.l === o.l ? 3 : 0) : -v;
      }, r.bad === 'req' ? -1e8 : 0);
      case 'card': return best(o => { const d = G.d(o.c), v = Cpu.cval(d); return r.bad === 'top' ? -v - (supOf(d) ? 0.5 : 0) : v; }, 0);
    }
    return 0;
  },
  /* 盤面の見きわめ（0〜1）：ライフの差・場・手札・チャクラ・伏せたカード */
  guess(g, p) {
    const S = r => { const P = g.P[r]; let v = P.life * 0.75 - (P.life < 5 ? (5 - P.life) * 0.5 : 0) + P.hand.length * 0.75 + P.chk * 0.45 + P.sup.length * 0.5 - (P.deck.length < 8 ? (8 - P.deck.length) * 0.9 : 0); for (let l = 0; l < 5; l++) if (P.line[l]) v += Cpu.val(g, r, l) * 0.8; return v; };
    return 1 / (1 + Math.exp(-0.28 * (S(p) - S(1 - p) + (g.turn === p ? 1 : -1))));
  },
  look: {
    n: 360, min: 6, z: 1, max: 12, deep: 2, acts: ['main', 'res', 'tgt'], guess: (g, p) => Cpu.guess(g, p),
    key: (X, r, o) => (o.k === 'no' ? 'no' : o.k === 'line' ? `l${o.p}${o.l}` : `${o.k}${noOf(o.c.id)}/${o.k === 'play' ? '' : o.l ?? ''}/${o.l2 ?? ''}${X.P[r.p].sup.includes(o.c) ? 's' : ''}`),
    /* 見えていないカード（2人のデッキの順番、相手の手札と伏せたカード）を配り直す。伏せたカードは、サポートを持つカードにする */
    deal(g, p, rnd, mix) {
      for (const s of [0, 1]) { const P = g.P[s]; if (s === p) { mix(P.deck); continue; } const pool = mix([...P.deck, ...P.hand, ...P.sup]); P.sup = P.sup.map(() => { const i = pool.findIndex(c => supOf(g.d(c)) && supOf(g.d(c)).t !== 'm'); return pool.splice(i < 0 ? pool.length - 1 : i, 1)[0]; }); P.hand = P.hand.map(() => pool.pop()); P.deck = pool; }
    },
  },
};
