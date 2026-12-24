/* ほろるーむ・にじるーむ・まべるーむ・おとるーむで共用 — c-look.js：CPUの先読み（強さ「つよい」）
 * 候補の手ごとに「見えていないカードを配り直して、試合の最後まで裏で進める」をくり返し、いちばん勝てた手を選ぶ。
 *   ・今の場面は、盤面を写して作る（エンジンの fork・resume。G.pt のある場面だけ）。写せない場面は、同じ種（seed）で始めて、これまでの答え（M.log）を入れ直して作る。画面の試合にはさわらない
 *   ・相手の手札・山札の順番は見ない（手札の枚数だけ同じにして、残りのカードから配り直す）。裏で進める時は、2人ともふつうの考え方（Cpu.pick）
 *   ・はじめは全部の候補を少しずつ試し、はっきり悪い候補から外して、残りをくわしく試す
 * ゲームごとの部分は cpu.js の Cpu.look：cands（候補）・deal（配り直し）・value（結果 0〜1）・fit（答えの確かめ。なければそのまま）・n（試す回数）・min・z（外す厳しさ）
 *   deep（何ターン先まで進めるか。なければ最後まで）・guess（途中で止めた盤面の見こみ 0〜1。deep がある時だけ） */
const LOOK_MS = 1000; // 1手に使う時間の上限（ミリ秒）
const lookRng = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
async function lookRun(cfg, db, log, p, a, seed) {
  const K = Cpu.look; let i = 0, first = true;
  const g = new Game(cfg, db, { ask: r => { if (i < log.length) return log[i++]; if (first) { first = false; K.deal(g, p, lookRng(seed)); return K.fit ? K.fit(g, r, a) : a; } return Cpu.pick(g, r, 1); } });
  await g.play(); return K.value(g, p);
}
/* 盤面の写しから進める。deep ターン先で止めて、そこの見こみ（guess）を使う */
const LOOK_STOP = new Error('stop');
async function lookFork(G, p, a, seed) {
  const K = Cpu.look, end = K.deep ? G.round + K.deep : 1e9; let first = true;
  const g = G.fork(null, lookRng(seed ^ 0x5bd1e995)); g.io = { ask: r => { if (first) { first = false; K.deal(g, p, lookRng(seed)); return a; } if (g.round >= end) throw LOOK_STOP; return Cpu.pick(g, r, 1); } };
  try { await g.resume(); } catch (e) { if (e !== LOOK_STOP) throw e; return K.guess(g, p); }
  return K.value(g, p);
}
async function lookPick(cfg, X, log, r, ms = LOOK_MS, live = () => true) {
  const K = Cpu.look, fk = !!X.fork && !!X.pt && X.pt.k === r.act, C = K.cands(X, r); if (C.length < 2) return C[0];
  const S = C.map(() => ({ s: 0, n: 0 })), m = i => S[i].s / S[i].n, t0 = performance.now(), base = (Math.random() * 1e9) | 0; let L = C.map((_, i) => i), t = t0;
  for (let k = 0, used = 0; used < K.n && L.length > 1; k++) {
    for (const i of L) {
      S[i].s += await (fk ? lookFork(X, r.p, C[i], base + k) : lookRun(cfg, X.db, log, r.p, C[i], base + k)); S[i].n++; used++;
      if (performance.now() - t > 10) { await new Promise(q => setTimeout(q, 0)); t = performance.now(); if (!live()) return C[0]; } // 画面が止まらないように、少しずつ進める
    }
    if (performance.now() - t0 > ms) break;
    if (k + 1 >= K.min && k % 2) { const b = L.reduce((x, i) => (m(i) > m(x) ? i : x), L[0]); L = L.filter(i => i === b || m(i) > m(b) - K.z * Math.sqrt(0.4 / (k + 1))); }
  }
  return C[L.reduce((x, i) => (m(i) > m(x) ? i : x), L[0])];
}
