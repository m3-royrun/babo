/* ホロビート・にじなな・オートリカで共用 — c-look.js：CPUの先読み（CPUはいつもこれで考える。強さは選べない）
 * 候補の手ごとに「見えていないカードを配り直して、試合の最後まで裏で進める」をくり返し、いちばん勝てた手を選ぶ。
 *   ・今の場面は、盤面を写して作る（エンジンの fork・resume。G.pt のある場面だけ）。写せない場面は、同じ種（seed）で始めて、これまでの答え（M.log）を入れ直して作る。画面の試合にはさわらない
 *   ・相手の手札・山札の順番は見ない（手札の枚数だけ同じにして、残りのカードから配り直す）。裏で進める時は、2人ともふつうの考え方（Cpu.pick）
 *   ・はじめは全部の候補を少しずつ試し、はっきり悪い候補から外して、残りをくわしく試す
 * ゲームごとの部分は cpu.js の Cpu.look：waste（候補から外すむだな手。on＝調べる手か、bad＝進めた結果がむだか）・cands（候補。なければ lookCands と、同じ手かを見る key）・deal（配り直し。mix はカードをまぜる関数）・fit（答えの確かめ。なければそのまま）・n（試す回数）・min・z（外す厳しさ）
 *   deep（何ターン先まで進めるか）・feat（見きわめに入れる数）・side（手番も見るか）。net.js（自己対戦で覚えた値）があるゲームだけ、deep ターン先で止めて、その盤面の見きわめ（0〜1）を使う */
const LOOK_MS = 1000; // 1手に使う時間の上限（ミリ秒）
const lookRng = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/* 結果（0〜1）。引き分けは 2 */
const lookValue = (g, p) => (g.winner === p ? 1 : g.winner === 2 ? 0.5 : 0);
const lookDeal = (g, p, seed) => { const rnd = lookRng(seed); Cpu.look.deal(g, p, rnd, a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }); };
/* 試す手：ふだんの手を先頭に、同じ手をまとめて、よさそうな順に。「終わる」はいつも試す */
function lookCands(X, r) {
  const K = Cpu.look; Cpu.pts = []; const h = Cpu.pick(X, r, 1), S = Cpu.pts; if (r.opts.length < 2 || !K.acts.includes(r.act)) return [h];
  const seen = new Set([K.key(X, r, r.opts[h])]), L = [];
  r.opts.forEach((o, i) => { if (o.k === 'man') return; const k = K.key(X, r, o); if (seen.has(k)) return; seen.add(k); L.push([i, o.k === 'no' ? 99 : S[i] ?? 0]); });
  return [h, ...L.sort((a, b) => b[1] - a[1]).slice(0, K.max - 1).map(x => x[0])];
}
async function lookRun(cfg, db, log, p, a, seed) {
  const K = Cpu.look; let i = 0, first = true;
  const g = new Game(cfg, db, { ask: r => { if (i < log.length) return log[i++]; if (first) { first = false; lookDeal(g, p, seed); return K.fit ? K.fit(g, r, a) : a; } return Cpu.pick(g, r, 1); } });
  await g.play(); return lookValue(g, p);
}
/* 盤面の見きわめ：この先 p が勝てそうな度合い（0〜1）。入力（自分側・相手側の feat と手番）→ 中間 h 個 → 1つの、小さなネットワーク */
const NETW = typeof NET === 'object' ? { h: NET.h, w: Float32Array.from(NET.w.split(' '), Number) } : null;
function netGuess(g, p) {
  const K = Cpu.look, { h, w } = NETW; return g.pure(() => {
    const x = [...K.feat(g, p), ...K.feat(g, 1 - p), !K.side ? 0 : g.turn === p ? 1 : -1], n = x.length, o = h * (n + 1); let z = w[o + h];
    for (let a = 0; a < h; a++) { const u = a * (n + 1); let y = w[u + n]; for (let j = 0; j < n; j++) y += w[u + j] * x[j]; z += w[o + a] * Math.tanh(y); } return 1 / (1 + Math.exp(-z));
  });
}
/* 盤面の写しから進める。deep ターン先で止めて、そこの見きわめを使う */
const LOOK_STOP = new Error('stop');
async function lookFork(G, p, a, seed) {
  const K = Cpu.look, guess = K.guess || (NETW && netGuess), end = K.deep && guess ? G.round + K.deep : 1e9; let first = true;
  const g = G.fork(null, lookRng(seed ^ 0x5bd1e995)); g.io = { ask: r => { if (first) { first = false; g.sim = 1; lookDeal(g, p, seed); return a; } if (g.round >= end) throw LOOK_STOP; return Cpu.pick(g, r, 1); } };
  try { await g.resume(); } catch (e) { if (e !== LOOK_STOP) throw e; return guess(g, p); }
  return lookValue(g, p);
}
/* 画面を動かすために、ひと息つく（setTimeout は何度も続けると1回4ミリ秒以上待たされるので、MessageChannel を使う） */
const lookCh = typeof MessageChannel === 'function' ? new MessageChannel() : null;
const lookRest = () => new Promise(q => { if (!lookCh) return setTimeout(q, 0); lookCh.port1.onmessage = () => q(); lookCh.port2.postMessage(0); });
/* a が b よりはっきり悪いか。同じ配り方どうしの差で見る（たまたまの運がそろうので、少ない回数で見分けられる） */
function worse(a, b, z) {
  const n = a.length, D = a.map((x, i) => x - b[i]), m = D.reduce((x, y) => x + y, 0) / n, v = D.reduce((t, x) => t + (x - m) ** 2, 0) / Math.max(1, n - 1);
  return m < -z * Math.sqrt((v + 0.02) / n);
}
/* その手を1回だけ進めて、次に行動・手番の終わりを選ぶ所で止めた盤面（K.waste のあるゲームだけ。相手はブロックしないものとする） */
async function lookStep(G, p, a, seed) {
  let first = true; const g = G.fork(null, lookRng(seed ^ 0x5bd1e995));
  g.io = { ask: r => { if (first) { first = false; g.sim = 1; lookDeal(g, p, seed); return a; } if (['main', 'act', 'set'].includes(r.act)) throw LOOK_STOP; const n = r.act === 'block' ? r.opts.findIndex(o => o.k === 'no') : -1; return n >= 0 ? n : Cpu.pick(g, r, 1); } };
  try { await g.resume(); } catch (e) { if (e !== LOOK_STOP) throw e; } return g;
}
/* むだな手（K.waste）を候補から外す。見えていないカードで結果が変わることがあるので、3通りの配り方で見て、2回以上むだなら外す。全部外れたら「終わる」 */
async function lookTrim(X, r, C) {
  const K = Cpu.look, out = [];
  for (const i of C) { let n = 0; if (K.waste.on(r.opts[i])) for (let k = 0; k < 3; k++) if (K.waste.bad(X, await lookStep(X, r.p, i, 7919 * (k + 1)), r.p, r.opts[i])) n++; if (n < 2) out.push(i); }
  return out.length ? out : [Math.max(0, r.opts.findIndex(o => o.k === 'no'))];
}
async function lookPick(cfg, X, log, r, ms = LOOK_MS, live = () => true) {
  const K = Cpu.look, fk = !!X.fork && !!X.pt && X.pt.k === r.act; let C = (K.cands || lookCands)(X, r); if (fk && K.waste) C = await lookTrim(X, r, C); if (C.length < 2) return C[0];
  const S = C.map(() => []), t0 = performance.now(), base = (Math.random() * 1e9) | 0; let L = C.map((_, i) => i), t = t0, n = 0; // S … 候補ごとの結果（n 回目までは、残っている全部の候補を試しおわっている）
  const mean = i => S[i].slice(0, n).reduce((x, y) => x + y, 0) / n, top = () => L.reduce((x, i) => (mean(i) > mean(x) ? i : x), L[0]), late = () => performance.now() - t0 > ms;
  all: for (let used = 0; used < K.n && L.length > 1; ) {
    for (const i of L) {
      S[i].push(await (fk ? lookFork(X, r.p, C[i], base + n) : lookRun(cfg, X.db, log, r.p, C[i], base + n))); used++;
      if (performance.now() - t > 12) { await lookRest(); t = performance.now(); if (!live()) return C[0]; } // 画面が止まらないように、少しずつ進める
      if (late()) { if (!n) { L = L.slice(0, L.indexOf(i) + 1); n = 1; } break all; } // 1周もできなかったら、試せた中で選ぶ
    }
    n++; const lap = (performance.now() - t0) / n, rest = (ms - (performance.now() - t0)) / lap; // あと何周できそうか
    if (n < K.min) { if (L.length > 3 && rest < K.min - n) L = L.slice().sort((a, b) => mean(b) - mean(a)).slice(0, Math.ceil(L.length / 2)).sort((a, b) => a - b); } // 時間が足りない端末では、よさそうな半分にしぼる
    else if (n % 2 === 0) { const b = top(); L = L.filter(i => i === b || !worse(S[i], S[b], K.z)); }
  }
  const b = top(), q = K.lazy ? C.findIndex(i => r.opts[i].k === 'no') : -1; // K.lazy … 「使わない・出さない」とほとんど変わらないなら、カードとエナを取っておく（ゲームごとの場面と幅）
  if (q >= 0 && q !== b && S[q].length) { const m = Math.min(S[q].length, S[b].length), d = S[b].slice(0, m).reduce((t, x, i) => t + x - S[q][i], 0) / m; if (d < (K.lazy[r.act] || 0)) return C[q]; }
  return C[b];
}
