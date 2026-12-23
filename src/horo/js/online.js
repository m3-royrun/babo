/* ほろるーむ — online.js：オンライン対戦のうち、このゲームだけの部分（本体は src/js/card/c-online.js）
 *   ・子に送る盤面では、親の手札・お互いの山札とハートの中身は送らない（枚数だけ）
 * 相手から届いたものは「データ」：番号や数字の形を確かめ、文字は esc() を通す */
/* ========== 盤面を送る形にする（親）・もどす（子） ========== */
const HID = { id: '?', n: '？', k: 'H', c: 'R', cost: 0, pow: 0, b: 0, r: '', tr: '', fx: '' };
function onEncode(X) {
  const c = x => (x.sil ? [x.u, x.id, x.sil] : [x.u, x.id]), P = p => ({
    dk: X.P[p].deck.length, h: p === 1 ? X.P[p].hand.map(c) : X.P[p].hand.length, ht: X.P[p].hearts.map(h => +!!h.down), e: X.P[p].ena.map(e => [e.c.u, e.c.id, +!!e.used]), g: X.P[p].grave.map(c),
    l: X.P[p].line.map(s => s && [+!!s.down, s.cs.map(c)]), z: X.P[p].zone.map(z => z.map(q => [q.c.u, q.c.id, q.as === 'W' ? 1 : 0])),
  });
  return { r: X.round, ph: X.phase, t: X.turn, f: X.first, bl: X.bl, fr: X.fresh, w: X.winner, rs: X.reason, n: X.names, lg: X.log.slice(-60).map(x => [x.p, x.t]), P: [P(0), P(1)] };
}
function onDecode(s) { // 形がおかしければ null
  try {
    const int = (v, a, b) => { if (!Number.isInteger(v) || v < a || v > b) throw 0; return v; }, arr = (a, n) => { if (!Array.isArray(a) || a.length > n) throw 0; return a; };
    const c = a => { if (!Array.isArray(a) || !card(a[1])) throw 0; return { u: int(a[0], 1, 9999), id: a[1] }; }, cs = a => { const o = c(a); if (a[2]) o.sil = int(+a[2], 0, 999); return o; };
    let hu = -1; const hid = n => Array.from({ length: int(n, 0, 60) }, () => ({ u: hu--, id: '?' }));
    const X = Object.create(Game.prototype);
    X.db = new Proxy({}, { get: (_, id) => (id === '?' ? HID : card(id) || HID) });
    X.P = arr(s.P, 2).map((p, k) => ({
      deck: hid(p.dk), hand: k === 1 ? arr(p.h, 60).map(cs) : hid(p.h), hearts: arr(p.ht, 60).map(d => ({ c: { u: hu--, id: '?' }, down: !!d })), chk: [], grave: arr(p.g, 60).map(cs),
      ena: arr(p.e, 60).map(a => ({ c: c(a), used: !!a[2] })), line: arr(p.l, 5).map(a => a && { down: !!a[0], cs: arr(a[1], 60).map(cs) }), zone: arr(p.z, 5).map(z => arr(z, 60).map(a => ({ c: c(a), as: a[2] ? 'W' : 'B' }))),
    }));
    if (X.P.length !== 2 || X.P.some(p => p.line.length !== 5 || p.zone.length !== 5 || p.line.some(l => l && !l.cs.length))) return null;
    return Object.assign(X, { round: int(s.r, 0, 999), phase: onStr(s.ph, 20), turn: int(s.t, 0, 1), first: int(s.f, 0, 1), bl: int(s.bl, -1, 4), fresh: s.fr, winner: s.w === 0 || s.w === 1 ? s.w : null, reason: onStr(s.rs, 80), names: arr(s.n, 2).map(x => onStr(x, 12)), log: arr(s.lg, 60).map(a => ({ p: a[0] === 0 || a[0] === 1 ? a[0] : -1, t: onStr(a[1]) })) });
  } catch (e) { return null; }
}
/* 選ぶ場面を送る形に（カードは番号だけ） */
const reqEnc = r => ({ p: r.p, act: r.act, text: r.text, n: r.n, need: r.need, opts: r.opts.map(o => ({ ...o, c: o.c && [o.c.u, o.c.id] })), show: (r.show || []).map(c => [c.u, c.id]) });
function reqDec(r, X) {
  if (!r || r.p !== 1 || !Array.isArray(r.opts) || !r.opts.length || r.opts.length > 400) return null;
  const all = new Map(X.P.flatMap(P => [...P.hand, ...P.grave, ...P.ena.map(e => e.c), ...P.line.flatMap(s => (s ? s.cs : [])), ...P.zone.flat().map(z => z.c)]).map(c => [c.u, c])), n = v => (Number.isInteger(v) ? v : undefined);
  const c = a => { if (!Array.isArray(a) || !card(a[1]) || !Number.isInteger(a[0])) return undefined; if (!all.has(a[0])) all.set(a[0], { u: a[0], id: a[1] }); return all.get(a[0]); };
  return { p: 1, act: onStr(r.act, 20), text: onStr(r.text), n: Number.isInteger(r.n) && r.n > 0 && r.n <= 60 ? r.n : 1, need: COLN[r.need] ? r.need : '', show: (Array.isArray(r.show) ? r.show : []).slice(0, 20).map(c).filter(Boolean), opts: r.opts.map(o => ({ k: onStr(o?.k, 8), u: n(o?.u), l: n(o?.l), p: n(o?.p), i: n(o?.i), as: o?.as === 'W' ? 'W' : 'B', pay: n(o?.pay), add: n(o?.add), label: onStr(o?.label, 80), c: c(o?.c) })) };
}

const ONG = {
  ...ONG_DECK, reqEnc, min: 25, score: P => P.hearts.reduce((t, h) => t + (h.down ? 1 : 2), 0), why: '残りのハートが多い', // ダウンは半分
  cutEnc: (k, d) => ({ l: d.l, n: d.n, dbl: d.dbl, tr: d.tr, m: d.m }),
  cutShow(m) {
    const n = v => Number.isInteger(v) && v >= 0 && v <= 60; if (m.k === 'note') return toast(onStr(m.m, 120));
    if ((m.k === 'battle' && n(m.l) && m.l < 5) || (m.k === 'enadraw' && Array.isArray(m.n) && m.n.length === 2 && m.n.every(n)) || m.k === 'overbeat' || m.k === 'lasttr' || (m.k === 'trigger' && ['E', 'O', 'D'].includes(m.tr))) cutin(m.k, { l: m.l, n: m.n, dbl: m.dbl === true, tr: m.tr });
  },
};
