/* まべるーむ — online.js：オンライン対戦のうち、このゲームだけの部分（本体は src/js/card/c-online.js）
 *   ・子に送る盤面では、親の手札・親のセットカード・お互いの山札の中身は送らない（枚数だけ）
 * 相手から届いたものは「データ」：番号や数字の形を確かめ、文字は esc() を通す */
const HID = { id: '?', n: '？', k: 'L', c: 'R', cost: 0, pow: 0, rg: 0, tg: '', fx: '' }, TMPK = ['pow', 'rng', 'lv', 'again', 'noatk', 'did', ...Object.keys(KWN).map(k => 'kw' + k)];
function onEncode(X) {
  const c = x => [x.u, x.id, x.o], P = p => ({
    dk: X.P[p].deck.length, h: p === 1 ? X.P[p].hand.map(c) : X.P[p].hand.length, g: X.P[p].grave.map(c), v: X.P[p].void.map(c), tl: X.P[p].tl,
    l: X.P[p].line.map(s => s && [s.set && p === 0 ? 0 : c(s.c), +!!s.set, s.in, s.un.map(c), Object.fromEntries(TMPK.filter(k => s.tmp[k]).map(k => [k, s.tmp[k]]))]),
  });
  return { r: X.round, ph: X.phase, t: X.turn, f: X.first, bt: X.bt && [X.bt.p, X.bt.l, X.bt.l2], fr: X.fresh, w: X.winner, rs: X.reason, n: X.names, lg: X.log.slice(-60).map(x => [x.p, x.t]), P: [P(0), P(1)] };
}
function onDecode(s) { // 形がおかしければ null
  try {
    const int = (v, a, b) => { if (!Number.isInteger(v) || v < a || v > b) throw 0; return v; }, arr = (a, n) => { if (!Array.isArray(a) || a.length > n) throw 0; return a; };
    const c = a => { if (!Array.isArray(a) || !card(a[1])) throw 0; return { u: int(a[0], 1, 9999), id: a[1], o: int(a[2], 0, 1) }; };
    let hu = -1; const hid = (n, o) => Array.from({ length: int(n, 0, 100) }, () => ({ u: hu--, id: '?', o })), X = Object.create(Game.prototype);
    X.db = new Proxy({}, { get: (_, id) => (id === '?' ? HID : card(id) || HID) });
    X.P = arr(s.P, 2).map((p, k) => ({
      deck: hid(p.dk, k), hand: k === 1 ? arr(p.h, 100).map(c) : hid(p.h, k), grave: arr(p.g, 100).map(c), void: arr(p.v, 100).map(c), tl: int(p.tl, 0, WIN_N),
      line: arr(p.l, 10).map(a => a && { c: a[0] === 0 ? hid(1, k)[0] : c(a[0]), set: a[1] === 1, in: int(a[2], 0, 999), un: arr(a[3], 100).map(c), tmp: Object.fromEntries(TMPK.filter(t => Number.isSafeInteger(a[4]?.[t])).map(t => [t, a[4][t]])) }),
    }));
    if (X.P.length !== 2 || X.P.some(p => p.line.length !== 10)) return null;
    const bt = Array.isArray(s.bt) ? { p: int(s.bt[0], 0, 1), l: int(s.bt[1], 0, 3), l2: int(s.bt[2], 0, 3) } : null;
    return Object.assign(X, { round: int(s.r, 0, 999), phase: onStr(s.ph, 20), turn: int(s.t, 0, 1), first: int(s.f, 0, 1), bt, once: new Set(), deep: 0, fresh: s.fr, winner: s.w === 0 || s.w === 1 ? s.w : null, reason: onStr(s.rs, 80), names: arr(s.n, 2).map(x => onStr(x, 12)), log: arr(s.lg, 60).map(a => ({ p: a[0] === 0 || a[0] === 1 ? a[0] : -1, t: onStr(a[1]) })) });
  } catch (e) { return null; }
}
/* 選ぶ場面を送る形に（カードは番号だけ。相手のセットカードは中身を送らない） */
const reqEnc = r => ({ p: r.p, act: r.act, text: r.text, opts: r.opts.map(o => { const s = o.k === 'line' && o.p === 0 && M.G.P[0].line[o.l]; return { ...o, c: o.c && !(s && s.set) ? [o.c.u, o.c.id, o.c.o] : undefined }; }), sel: r.sel || [] });
function reqDec(r, X) {
  if (!r || r.p !== 1 || !Array.isArray(r.opts) || !r.opts.length || r.opts.length > 400) return null;
  const all = new Map(X.P.flatMap(P => [...P.hand, ...P.grave, ...P.void, ...P.line.flatMap(s => (s ? [s.c, ...s.un] : []))]).map(c => [c.u, c])), n = v => (Number.isInteger(v) ? v : undefined);
  const c = a => { if (!Array.isArray(a) || !card(a[1]) || !Number.isInteger(a[0])) return undefined; if (!all.has(a[0])) all.set(a[0], { u: a[0], id: a[1], o: a[2] === 1 ? 1 : 0 }); return all.get(a[0]); };
  return { p: 1, act: onStr(r.act, 20), text: onStr(r.text), sel: (Array.isArray(r.sel) ? r.sel : []).slice(0, 60).map(n), opts: r.opts.map(o => { const x = { k: onStr(o?.k, 8), u: n(o?.u), l: n(o?.l), l2: n(o?.l2), p: n(o?.p), i: n(o?.i), air: o?.air === 1 ? 1 : 0, label: onStr(o?.label, 120), c: c(o?.c) }; if (!x.c && ['skill', 'hand', 'card'].includes(x.k)) x.k = 'btn'; return x; }) };
}
const ONG = {
  ...ONG_DECK, reqEnc, min: 30, score: P => P.tl, why: 'ラッシュポイントが多い',
  cutEnc: (k, d) => ({ p: d.p, a: d.a, b: d.b, n: d.n, v: d.v, m: d.m }),
  cutShow(m) {
    const n = v => Number.isSafeInteger(v) && v >= 0, p = m.p === 0 || m.p === 1; if (m.k === 'note') return toast(onStr(m.m, 120));
    if ((m.k === 'turn' && p) || (m.k === 'battle' && n(m.a) && n(m.b)) || (m.k === 'point' && p && n(m.n) && n(m.v))) cutin(m.k, { p: m.p, a: m.a, b: m.b, n: m.n, v: m.v });
  },
};
