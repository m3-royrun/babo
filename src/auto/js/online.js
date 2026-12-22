/* おとるーむ — online.js：オンライン対戦のうち、このゲームだけの部分（本体は src/js/card/c-online.js）
 *   ・子に送る盤面では、親の手札と山札の中身は送らない（枚数だけ）
 * 相手から届いたものは「データ」：番号や数字の形を確かめ、文字は esc() を通す */
/* ========== 盤面を送る形にする（親）・もどす（子） ========== */
const C2 = c => [c.u, c.id, +!!c.rest, c.ma || 0, c.mn || 0];
function onEncode(X) { // 子に見せてよいものだけ：親の手札と山札は枚数だけ送る
  return { k: X.P.map(P => P.k), P: X.P.map((P, p) => ({ l: P.life, a: +P.aw, r: +P.rest, t: P.tdmg, h: p === 1 ? P.hand.map(C2) : P.hand.length, e: P.ene.map(C2), s: P.stage.map(C2) })), d: X.deck.length, g: X.trash.map(C2), m: X.mk, t: X.turn, f: X.first, r: X.round, ph: X.phase, w: X.winner, rs: X.reason, n: X.names, fr: X.fresh, lg: X.log.slice(-60).map(x => [x.p, x.t]) };
}
function onDecode(s) { // 形がおかしければ null
  try {
    const int = (v, a, b) => { if (!Number.isInteger(v) || v < a || v > b) throw 0; return v; }, arr = (a, n) => { if (!Array.isArray(a) || a.length > n) throw 0; return a; };
    const c = a => { if (!Array.isArray(a) || !Object.hasOwn(ENT, a[1]) || ENT[a[1]].t === 'M') throw 0; const o = { u: int(a[0], 1, 9999), id: a[1], rest: !!a[2] }; if (a[3] === 'K' || a[3] === 'C') o.ma = a[3]; if (a[4]) o.mn = int(a[4], 1, 6); return o; }, cs = a => arr(a, 80).map(c);
    let hu = -1; const hid = n => Array.from({ length: int(n, 0, 80) }, () => ({ u: hu--, id: '?' })), X = Object.create(Game.prototype); X.db = ENT; X.io = {};
    if (arr(s.k, 2).length !== 2 || !s.k.every(k => Object.hasOwn(ENT, k) && ENT[k].t === 'M') || arr(s.P, 2).length !== 2) return null;
    X.P = s.P.map((p, i) => ({ k: s.k[i], life: int(p.l, 0, LIFE_MAX), aw: !!p.a, rest: !!p.r, tdmg: int(p.t, 0, 999), hand: i === 1 ? cs(p.h) : hid(p.h), ene: cs(p.e), stage: arr(p.s, STAGE_MAX).map(c) }));
    return Object.assign(X, { deck: hid(s.d), trash: cs(s.g), out: [], mk: int(s.m, -TRACK_MAX, TRACK_MAX), turn: int(s.t, 0, 1), first: int(s.f, 0, 1), round: int(s.r, 0, 999), phase: onStr(s.ph, 20), winner: [0, 1, 2].includes(s.w) ? s.w : null, reason: onStr(s.rs, 80), names: arr(s.n, 2).map(x => onStr(x, 12)), fresh: Number.isInteger(s.fr) ? s.fr : null, log: arr(s.lg, 60).map(a => ({ p: a[0] === 0 || a[0] === 1 ? a[0] : -1, t: onStr(a[1]) })) });
  } catch (e) { return null; }
}
function reqDec(r, X) { // 選ぶ場面。選べるカードは番号だけ届くので、盤面にあるものだけを使う
  if (!r || r.p !== 1) return null; if (r.act === 'main') return { p: 1, act: 'main', text: onStr(r.text) };
  const from = ['hand', 'ene', 'oene', 'stage', 'ostage', 'trash'].includes(r.from) ? r.from : 'hand', b = { p: 1, act: r.act, from, text: onStr(r.text) }, us = (Array.isArray(r.us) ? r.us : []).slice(0, 80).filter(u => zoneOf(X, b).some(c => c.u === u));
  if (r.act === 'pick') return us.length && Number.isInteger(r.n) && r.n >= 1 && r.n <= us.length ? { ...b, us, n: r.n } : null;
  if (r.act === 'choice') { const opts = (Array.isArray(r.opts) ? r.opts : []).slice(0, 9).filter(o => o && Number.isInteger(o.v)).map(o => ({ v: o.v, label: onStr(o.label, 40) })); return opts.length ? { ...b, us, opts } : null; }
  return null;
}
/* 答えを送る形に（余計なものは送らない・受け取らない） */
const ansPure = a => { if (!a || typeof a !== 'object') return null; const o = {}; if (['ene', 'res', 'atk', 'use', 'kishi', 'end'].includes(a.a)) o.a = a.a; if (Array.isArray(a.u)) o.u = a.u.slice(0, 60).filter(Number.isInteger); if (Number.isInteger(a.s)) o.s = a.s; if (Number.isInteger(a.v)) o.v = a.v; return o; };

const CUTS = ['turn', 'atk', 'awaken']; // 子にも出す大きな表示：ターンの始まり・直接攻撃・覚醒
const ONG = {
  min: 40, score: P => P.life, why: '残りのライフが多い',
  mine(err) { const v = $('#sd0').value; return v === RANDOM || ENT[v]?.t === 'M' ? { kishi: v } : void err('機士を選んでください'); },
  hello: S => ({ k: S.kishi }),
  accept(m, S) {
    if (m.k !== RANDOM && !(typeof m.k === 'string' && Object.hasOwn(ENT, m.k) && ENT[m.k].t === 'M')) return '機士を選び直してください';
    if (m.k !== RANDOM && m.k === S.kishi) return `相手も ${ENT[m.k].n} を選んでいます。機士カードは1枚ずつなので、別の機士で参加してください`;
    return names => startGame({ mode: 'online', lv: '1', seed: newSeed(), kishi: pickKishi(S.kishi, m.k), names, cards: ENT });
  },
  auto: r => Cpu.pick(M.G, r, 1), pure: ansPure, read: (r, i) => { const v = ansPure(i); return v && M.G.valid(r, v) ? v : null; }, reqEnc: r => r,
  cutEnc: (k, d) => CUTS.includes(k) && { p: d.p, n: d.n },
  cutShow(m) { if (CUTS.includes(m.k) && (m.p === 0 || m.p === 1)) banner(m.k, { p: m.p, n: m.k === 'atk' ? Math.max(0, Math.min(99, +m.n || 0)) : onStr(m.n, 30) }); },
  clear: () => clearSel(), say: t => M.G.say(-1, t),
};
const ON_WHAT = '機士';
/* ルームに入っている間は、機士・名前・モードを変えられないようにする */
function onLock(S) {
  $('#sd0').disabled = $('#sn0').disabled = !!S; document.querySelectorAll('[name=mode]').forEach(r => (r.disabled = !!S)); if (S?.kishi) $('#sd0').value = S.kishi;
}
