/* デッキを組むカードゲームの共通部分 — d-engine.js：対戦エンジンの土台（画面とは独立）。各ゲームの engine.js の Game がこれを引きつぐ
 * 選択はすべて ask() を通る。同じ種（seed）と答えを入れ直すと同じ試合になる（1手戻す・再開・プレイ学習に使う） */
/* カードのIDは「番号」か「番号_レアリティ」。レアリティがちがっても、番号が同じなら同じカード */
const noOf = id => String(id).split('_')[0], sameNo = (a, b) => noOf(a) === noOf(b);
class GameOver extends Error {}
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
class GameBase {
  constructor(cfg, db, io) {
    this.db = db; this.io = io; this.names = cfg.names; this.rand = rng(cfg.seed);
    this.round = 0; this.phase = 'じゅんび'; this.turn = 0; this.log = []; this.winner = null; this.reason = ''; this.fresh = null;
  }
  pickFirst(cfg) { return cfg.first === 0 || cfg.first === 1 ? cfg.first : this.rand() < 0.5 ? 0 : 1; } // 山札を混ぜたあとに呼ぶ（乱数の順番が変わると、前の記録を再現できない）
  order() { return [this.turn, 1 - this.turn]; }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  d(c) { return this.db[c.id]; }
  nm(c) { return `《${this.d(c).n}》`; }
  say(t, p = -1) { this.log.push({ t, p, r: this.round }); }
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
