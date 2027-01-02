/* ナルトカード — online.js：オンライン対戦のうち、このゲームだけの部分（本体は card/c-online.js）
 *   ・子に送る盤面では、親の手札・親の伏せたサポート・お互いのデッキの中身は送らない（枚数だけ）
 * 相手から届いたものは「データ」：番号や数字の形を確かめ、文字は esc() を通す */
const HID = { id: '?', n: '？', k: 'C', c: '', cost: 0, dmg: 0, pow: 0, hp: 0, tg: '', sn: '', fx: '' };
function onEncode(X) {
  const c = x => [x.u, x.id], sp = s => s && [c(s.c), +!!s.rest, s.in, s.dam, +!!s.neg, s.lock || 0, s.tmp.pow || 0, s.tmp.dmg || 0, +!!s.tmp.rush, +!!s.tmp.imm], P = p => { const Q = X.P[p], hid = L => (p === 1 ? L.map(c) : L.length); return { dk: Q.deck.length, h: hid(Q.hand), s: hid(Q.sup), g: Q.grave.map(c), l: Q.line.map(sp), ld: sp(Q.lead), k: Q.chk, m: +!!Q.summon, lf: Q.life, sl: Q.seal }; };
  return { ...onHead(X), a0: X.at0 && [X.at0.p, X.at0.l, X.at0.l2], P: [P(0), P(1)] };
}
function onDecode(s) { // 形がおかしければ null
  try {
    const int = onInt, arr = onArr, num = v => int(v, -999, 9999); let hu = -1; const hid = n => Array.from({ length: int(n, 0, 60) }, () => ({ u: hu--, id: '?' })), cs = a => arr(a, 60).map(onCardS);
    const sp = a => a && { c: onCardS(a[0]), rest: !!a[1], in: int(a[2], 0, 999), dam: num(a[3]), neg: +!!a[4], lock: int(a[5], 0, 999), tmp: { pow: num(a[6]), dmg: num(a[7]), rush: +!!a[8], imm: +!!a[9] } }, X = Object.create(Game.prototype); X.db = onDb();
    X.P = arr(s.P, 2).map((p, k) => ({ deck: hid(p.dk), hand: k ? cs(p.h) : hid(p.h), sup: k ? cs(p.s) : hid(p.s), grave: cs(p.g), line: arr(p.l, 5).map(sp), lead: sp(p.ld), chk: int(p.k, 0, 9), summon: !!p.m, life: int(p.lf, 0, 999), seal: int(p.sl, 0, 999) }));
    if (X.P.length !== 2 || X.P.some(p => p.line.length !== 5 || !p.lead)) return null;
    const at0 = Array.isArray(s.a0) ? { p: int(s.a0[0], 0, 1), l: int(s.a0[1], 0, 5), l2: int(s.a0[2], 0, 5) } : null; return Object.assign(X, onBack(s), { at0 });
  } catch { return null; }
}
/* 選ぶ場面を送る形に（カードは番号だけ） */
const reqEnc = r => ({ p: r.p, act: r.act, text: r.text, bad: r.bad || '', opts: r.opts.map(o => ({ ...o, c: o.c && [o.c.u, o.c.id] })) });
function reqDec(r, X) {
  if (!reqOk(r)) return null; const c = reqCard(X.P.flatMap(P => [...P.hand, ...P.sup, ...P.grave, P.lead.c, ...P.line.flatMap(s => (s ? [s.c] : []))])), n = v => (Number.isInteger(v) ? v : undefined);
  return { p: 1, act: onStr(r.act, 20), text: onStr(r.text), bad: onStr(r.bad ?? '', 10), opts: r.opts.map(o => ({ k: onStr(o?.k, 8), u: n(o?.u), l: n(o?.l), l2: n(o?.l2), p: n(o?.p), i: n(o?.i), v: onStr(o?.v ?? '', 2), pay: n(o?.pay), label: onStr(o?.label, 80), c: c(o?.c) })) };
}
const ONG = {
  ...ONG_DECK, reqEnc, cutEnc: (k, d) => ({ p: d.p, l: d.l, l2: d.l2, n: d.n, m: d.m, id: d.id }),
  cutShow(m) {
    const at = (v, a = 0) => Number.isInteger(v) && v >= a && v <= LD, p = m.p === 0 || m.p === 1; if (m.k === 'note') return toast(onStr(m.m, 120)); if (!p) return;
    if (m.k === 'turn' || (['place', 'destroy'].includes(m.k) && at(m.l)) || (m.k === 'hit' && at(m.l) && at(m.l2) && Number.isInteger(m.n)) || (m.k === 'glow' && at(m.l, -1)) || (m.k === 'eff' && card(m.id))) cutin(m.k, { p: m.p, l: m.l, l2: m.l2, n: m.n, id: m.id, m: onStr(m.m, 120) });
  },
};
