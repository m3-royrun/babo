/* デッキを組むカードゲームの共通部分 — d-engine.js：対戦エンジンの土台（画面とは独立）。各ゲームの engine.js の Game がこれを引きつぐ
 * 選択はすべて ask() を通る。同じ種（seed）と答えを入れ直すと同じ試合になる（1手戻す・再開・プレイ学習に使う） */
/* カードのIDは「番号」か「番号_レアリティ」。レアリティがちがっても、番号が同じなら同じカード */
const noMap = new Map(), noOf = id => { let v = noMap.get(id); if (v === undefined) noMap.set(id, (v = String(id).split('_')[0])); return v; }, sameNo = (a, b) => noOf(a) === noOf(b);
class GameOver extends Error {}
const CDEF = Symbol('def');
/* CPUの手の選び方（各ゲームの cpu.js の PN）：手ごとの数（F）を小さな計算に通して、点のいちばん高い手 b と、手ごとの点 S を返す。skip … 選ばない手 */
function pnBest(N, F, skip) {
  const { h, w } = N, S = []; let b = 0, bv = -1e9;
  for (let i = 0; i < F.length; i++) {
    if (skip?.(i)) continue;
    const x = F[i], n = x.length, t = h * (n + 1); let z = 0;
    for (let a = 0; a < h; a++) { const u = a * (n + 1); let y = w[u + n]; for (let j = 0; j < n; j++) y += w[u + j] * x[j]; if (y > 0) z += w[t + a] * y; }
    S[i] = z; if (z > bv) { bv = z; b = i; }
  }
  return { b, S };
}
/* 盤面の写し。同じものを指しているところは、写しの中でも同じものになる */
function cloneIn(o, m) {
  if (o === null || typeof o !== 'object' || (m.fixed && o[CDEF])) return o; let v = m.get(o); if (v) return v;
  if (Array.isArray(o)) { v = []; m.set(o, v); for (const x of o) v.push(cloneIn(x, m)); return v; }
  if (o instanceof Set) { v = new Set(o); m.set(o, v); return v; }
  v = {}; m.set(o, v); for (const k in o) v[k] = cloneIn(o[k], m); if (o[CDEF]) v[CDEF] = o[CDEF]; return v;
}
const stair = (v, n) => Array.from({ length: n }, (_, i) => (v > i ? 1 : 0)); // 数を階段の形に（3 → 1,1,1,0,…）。CPU の見きわめ用
const NOFORK = new Set(['db', 'io', 'log', 'rand', 'names', 'mm', 'snap', 'treeKeep']);
class GameBase {
  constructor(cfg, db, io) {
    this.db = db; this.io = io; this.names = cfg.names; this.rand = rng(cfg.seed);
    this.round = 0; this.phase = 'じゅんび'; this.turn = 0; this.log = []; this.winner = null; this.reason = ''; this.fresh = null;
  }
  /* CPUの先読み用：いまの盤面を写して、選ぶ場面（this.pt）から先を進められる試合を作る。ログは書かない。続きは resume() */
  fork(io, rand) {
    const g = Object.create(this.syncTwin || Object.getPrototypeOf(this)), m = new Map(); m.fixed = !!this.fixed; if (m.fixed) for (const P of this.P) for (const c of P.deck) if (!c[CDEF]) this.d(c); // fixed … カード自体に印を書きこまないゲーム（カードは写さずに使い回せる）
    for (const k of Object.keys(this)) if (!NOFORK.has(k)) g[k] = cloneIn(this[k], m);
    g.db = this.db; g.io = io; g.names = this.names; g.rand = rand; g.log = []; g.mm = null; g.say = () => {}; g.nm = () => ''; return g;
  }
  async resume() { try { await this.main(this.pt); } catch (e) { if (!(e instanceof GameOver)) throw e; } return this.winner; }
  /* 盤面が変わらない間（出せる手をならべる時・CPUが考える時）は、同じ計算をくり返さない */
  pure(fn) { if (this.mm) return fn(); this.mm = new Map(); try { return fn(); } finally { this.mm = null; } }
  pickFirst(cfg) { return cfg.first === 0 || cfg.first === 1 ? cfg.first : this.rand() < 0.5 ? 0 : 1; } // 山札を混ぜたあとに呼ぶ（乱数の順番が変わると、前の記録を再現できない）
  order() { return [this.turn, 1 - this.turn]; }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  d(c) { return c[CDEF] ?? (c[CDEF] = this.db[c.id]); } // カード1枚ごとに控える（Symbol なので、記録や通信には出ない）
  nm(c) { return cnPut(c.id, `《${this.d(c).n}》`); } // どのカードかも控える（ログのカード名をタップすると、そのカードが出る）
  say(t, p = -1) { const c = cnLinks(t); this.log.push({ t, p, r: this.round, ...(c && { c }) }); }
  ev(k, d) { return this.io.ev ? this.io.ev(k, d) : undefined; }
  async ask(p, act, text, opts, extra = {}) {
    if (!opts.length) return null;
    if (opts.length === 1 && !extra.force) return opts[0];
    const i = await this.io.ask({ p, act, text, opts, ...extra });
    if (!opts[i]) throw new Error('bad answer');
    return opts[i];
  }
  // してもよい（選ばないこともできる）
  async may(p, act, text, opts, no = 'しない', extra = {}) {
    if (!opts.length) return null;
    const o = await this.ask(p, act, text, [...opts, { k: 'no', label: no }], extra);
    return o.k === 'no' ? null : o;
  }
  take(a, c) { const i = a.indexOf(c); if (i >= 0) a.splice(i, 1); return c; }
}
