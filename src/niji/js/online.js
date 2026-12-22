/* にじるーむ — online.js：オンライン対戦のうち、このゲームだけの部分（本体は src/js/card/c-online.js）
 *   ・子に送る盤面では、親の手札・お互いの山札とハートの中身は送らない（枚数だけ）
 * 相手から届いたものは「データ」：番号や数字の形を確かめ、文字は esc() を通す */
/* ========== 盤面を送る形にする（親）・もどす（子） ========== */
const HID = { id: '?', n: '？', k: 'E', c: 'S', cost: 0, pow: 0, cl: '', tg: '', lim: '', io: 0, fx: '' };
function onEncode(X) { // 1（子）の手札とセットは送る。0（親）のものと、裏のカラーカードの色は送らない
  const c = x => [x.u, x.id], z = s => s && [c(s.c), s.un.map(c)], P = p => ({
    dk: X.P[p].deck.length, h: p === 1 ? X.P[p].hand.map(c) : X.P[p].hand.length, g: X.P[p].grave.map(c), nj: X.P[p].niji.join(''), co: X.P[p].col.map(v => (v ? (v.up ? v.c : '?') : '')),
    ch: z(X.P[p].ch), st: z(X.P[p].stage), se: X.P[p].set ? (p === 1 ? c(X.P[p].set) : 1) : 0, l: X.P[p].line.map(s => s && [c(s.c), +!!s.yoko, s.in, s.un.map(c), +!!s.hold, s.tmp.pow || 0, +!!s.tmp.allc, +!!s.tmp.nocall]),
  });
  return { r: X.round, ph: X.phase, t: X.turn, f: X.first, bt: X.bt && [X.bt.p, X.bt.l, X.bt.l2 ?? -1], fr: X.fresh, w: X.winner, rs: X.reason, n: X.names, lg: X.log.slice(-60).map(x => [x.p, x.t]), P: [P(0), P(1)] };
}
function onDecode(s) { // 形がおかしければ null
  try {
    const int = (v, a, b) => { if (!Number.isInteger(v) || v < a || v > b) throw 0; return v; }, arr = (a, n) => { if (!Array.isArray(a) || a.length > n) throw 0; return a; };
    const c = a => { if (!Array.isArray(a) || !card(a[1])) throw 0; return { u: int(a[0], 1, 9999), id: a[1] }; }, cs = a => { const o = c(a); if (a[2]) o.sil = int(+a[2], 0, 999); return o; };
    let hu = -1; const hid = n => Array.from({ length: int(n, 0, 60) }, () => ({ u: hu--, id: '?' })), un = a => arr(a, 60).map(cs), zo = a => a && { c: cs(a[0]), un: un(a[1]) };
    const X = Object.create(Game.prototype);
    X.db = new Proxy({}, { get: (_, id) => (id === '?' ? HID : card(id) || HID) });
    X.P = arr(s.P, 2).map((p, k) => ({
      deck: hid(p.dk), hand: k === 1 ? arr(p.h, 60).map(cs) : hid(p.h), grave: arr(p.g, 60).map(cs), niji: [...onStr(p.nj, 7)].filter(c => COLS7.includes(c)), ch: zo(p.ch), stage: zo(p.st), set: p.se ? (k === 1 ? cs(p.se) : { u: hu--, id: '?' }) : null,
      col: arr(p.co, 7).map(v => (v === '' ? null : v === '?' ? { c: '?', up: false } : COLN[v] ? { c: v, up: true } : null)),
      line: arr(p.l, 5).map(a => a && { c: cs(a[0]), yoko: !!a[1], in: int(a[2], 0, 999), un: un(a[3]), hold: !!a[4], tmp: { pow: Number.isSafeInteger(a[5]) ? a[5] : 0, allc: +!!a[6], nocall: +!!a[7] } }),
    }));
    if (X.P.length !== 2 || X.P.some(p => p.line.length !== 5 || p.col.length !== 7)) return null;
    const bt = Array.isArray(s.bt) ? { p: int(s.bt[0], 0, 1), l: int(s.bt[1], 0, 4), l2: s.bt[2] === -1 ? null : int(s.bt[2], 0, 4) } : null;
    return Object.assign(X, { round: int(s.r, 0, 999), phase: onStr(s.ph, 20), turn: int(s.t, 0, 1), first: int(s.f, 0, 1), bt, once: new Set(), fresh: s.fr, winner: s.w === 0 || s.w === 1 ? s.w : null, reason: onStr(s.rs, 80), names: arr(s.n, 2).map(x => onStr(x, 12)), log: arr(s.lg, 60).map(a => ({ p: a[0] === 0 || a[0] === 1 ? a[0] : -1, t: onStr(a[1]) })) });
  } catch (e) { return null; }
}
/* 選ぶ場面を送る形に（カードは番号だけ） */
const reqEnc = r => ({ p: r.p, act: r.act, text: r.text, opts: r.opts.map(o => ({ ...o, c: o.c && [o.c.u, o.c.id] })), show: (r.show || []).map(c => [c.u, c.id]), sel: r.sel || [] });
function reqDec(r, X) {
  if (!r || r.p !== 1 || !Array.isArray(r.opts) || !r.opts.length || r.opts.length > 400) return null;
  const all = new Map(X.P.flatMap(P => [...P.hand, ...P.grave, ...(P.set ? [P.set] : []), ...(P.ch ? [P.ch.c] : []), ...(P.stage ? [P.stage.c] : []), ...P.line.flatMap(s => (s ? [s.c] : []))]).map(c => [c.u, c])), n = v => (Number.isInteger(v) ? v : undefined);
  const c = a => { if (!Array.isArray(a) || !card(a[1]) || !Number.isInteger(a[0])) return undefined; if (!all.has(a[0])) all.set(a[0], { u: a[0], id: a[1] }); return all.get(a[0]); };
  return { p: 1, act: onStr(r.act, 20), text: onStr(r.text), show: (Array.isArray(r.show) ? r.show : []).slice(0, 20).map(c).filter(Boolean), sel: (Array.isArray(r.sel) ? r.sel : []).slice(0, 20).map(n), opts: r.opts.map(o => ({ k: onStr(o?.k, 8), u: n(o?.u), l: n(o?.l), l2: n(o?.l2), p: n(o?.p), i: n(o?.i), v: COLN[o?.v] ? o.v : '', up: o?.up === 1 ? 1 : 0, pay: n(o?.pay), label: onStr(o?.label, 80), c: c(o?.c) })) };
}

const ONG = {
  ...ONG_DECK, reqEnc, min: 25, score: P => 7 - P.niji.length, why: 'にじエリアのカラーカードが少ない',
  cutEnc: (k, d) => ({ p: d.p, a: d.a, b: d.b, c: d.c, ok: d.ok, n: d.n, m: d.m }),
  cutShow(m) {
    const n = v => Number.isSafeInteger(v) && v >= 0, p = m.p === 0 || m.p === 1; if (m.k === 'note') return toast(onStr(m.m, 120));
    if ((m.k === 'turn' && p) || (m.k === 'battle' && n(m.a) && n(m.b)) || (m.k === 'color' && COLN[m.c] && n(m.n) && m.n <= 7)) cutin(m.k, { p: m.p, a: m.a, b: m.b, c: m.c, ok: m.ok === true, n: m.n });
  },
};
