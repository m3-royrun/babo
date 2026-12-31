/* ホロビート・にじななで共用 — c-tree.js：CPUの先読み（自分のターンの手順をまるごと試す。Cpu.look.tree のあるゲームで使う）
 * c-look.js の先読みは「最初の1手」だけを比べ、続きはふだんの考え方に任せる。こちらは、コストの払い方・効果の対象・行動の順番もふくめて、自分のターンの続きの手も木の形で試す。
 *   ・1回ごとに、見えていないカードを配り直し（lookDeal）、よさそうな手・まだあまり試していない手を選んで進め、deep ターン先で止めて盤面の見きわめ（treeGuess）を使う
 *   ・選ぶ場面ごとに写しを取っておき（snapTake）、そこからの答えを入れ直して、今の場面まで進める（コストや対象のように、写しから始められない場面でも試せる）
 *   ・いちばん多く試した手＝いちばんよかった手を選ぶ
 * ゲームごとの部分は cpu.js の Cpu.look：akey（配り直しても変わらない、手の印）・futile（はっきりむだな手）・feat と road（見きわめに入れる数）・zones（どのカードがどこにあるか）
 *   tacts（調べる場面）・tn（試す回数の上限）・c（まだ試していない手を試す度合い）・fpu・hb・temp（はじめの見こみのつけ方）・exp（何回通ったら枝を分けるか） */

/* 盤面の見きわめ：盤面の数＋カードの場所（カード1枚ごとの値を、場所ごとに足す）→ 中間 h → 中間 h2 → 1つ。値は net.js の NETT（tools/cpu-train/card/ の coll2.js・vfit.c で覚えさせたもの） */
const TNET = typeof NETT === 'object' ? (() => {
  const { nd, nc, nz, e, h, h2, s } = NETT, b = atob(NETT.w), n = b.length / 2, w = new Float32Array(n), I = nd + nz * e, O1 = nc * e, O2 = O1 + (I + 1) * h, O3 = O2 + (h + 1) * h2;
  for (let i = 0; i < n; i++) { const v = b.charCodeAt(2 * i) | (b.charCodeAt(2 * i + 1) << 8); w[i] = ((v > 32767 ? v - 65536 : v) / 32767) * s[i < O1 ? 0 : i < O2 ? 1 : i < O3 ? 2 : 3]; }
  if (n !== O3 + h2 + 1) throw new Error('net.js');
  /* 0 でない入力の列だけを足せばすむように並べかえておく。カードの分は、場所ごとに先に計算しておく */
  const D = new Float32Array(nd * h), Z = new Float32Array(nz * nc * h), B = new Float32Array(h);
  for (let a = 0; a < h; a++) {
    const u = O1 + a * (I + 1); B[a] = w[u + I]; for (let j = 0; j < nd; j++) D[j * h + a] = w[u + j];
    for (let z = 0; z < nz; z++) for (let c = 0; c < nc; c++) { let t = 0; for (let j = 0; j < e; j++) t += w[u + nd + z * e + j] * w[c * e + j]; Z[(z * nc + c) * h + a] = t; }
  }
  return { nc, h, h2, w, D, Z, B, O2, O3, y: new Float32Array(h) };
})() : null;
function treeGuess(g, p) {
  const K = Cpu.look, { nc, h, h2, w, D, Z, B, O2, O3, y } = TNET; return g.pure(() => {
    let k = 0; y.set(B); const put = v => { if (v) for (let a = 0, o = k * h; a < h; a++) y[a] += v * D[o + a]; k++; };
    for (const s of [p, 1 - p]) { for (const v of K.feat(g, s)) put(v); for (const v of K.road(g, s)) put(v); } put(K.side ? (g.turn === p ? 1 : -1) : 0);
    const L = K.zones(g, p); for (let i = 0; i < L.length && i < 64; i++) for (let a = 0, o = ((L[i] >> 9) * nc + (L[i] & 511)) * h; a < h; a++) y[a] += Z[o + a];
    let z = w[O3 + h2]; for (let q = 0; q < h2; q++) { const u = O2 + q * (h + 1); let t = w[u + h]; for (let a = 0; a < h; a++) if (y[a] > 0) t += w[u + a] * y[a]; if (t > 0) z += w[O3 + q] * t; } return 1 / (1 + Math.exp(-z));
  });
}
/* 選ぶ場面の写し：写しから始められる場面（G.pt）が来るたびに取り直し、そのあとの答えを L に足していく（d-play.js の ask から呼ぶ） */
const snapTake = (G, r) => { if (G.pt && G.pt.k === r.act && G.syncTwin) G.snap = { F: G.fork(null, rng(G.rand.now())), L: [], all: G.snap?.all || 0 }; };
const snapPut = (G, i) => { if (G?.snap) { G.snap.L.push(i); G.snap.all++; } };
const treeNode = () => ({ n: 0, q: 0, A: null, last: null });
/* 枝を足す：この場面の手と、はじめの見こみ（ふだんの考え方の点から） */
function treeOpen(N, g, r) {
  const K = Cpu.look; N.A ||= new Map(); Cpu.pts = []; const h = Cpu.pick(g, r, 1), S = Cpu.pts || [], pn = Cpu.PN?.[r.act], T = pn ? K.temp.pn : K.temp.w, E = []; let mx = -1e9, t = 0;
  r.opts.forEach((o, i) => { if (o.k === 'man' || K.futile?.(g, r.p, o)) return; const s = pn ? S[i] ?? -5 : i === h ? Math.max(S[i] ?? 0, 0) : S[i] ?? (o.k === 'no' ? 0 : -1); E.push([K.akey(g, r, o), s]); if (s > mx) mx = s; });
  const hk = K.akey(g, r, r.opts[h]), P = new Map(); for (const [k, s] of E) { const w = Math.exp((s - mx) / T) + (k === hk ? K.hb : 0) + 0.02; if (!(P.get(k) >= w)) P.set(k, w); } for (const w of P.values()) t += w;
  for (const [k, w] of P) if (!N.A.has(k)) N.A.set(k, { p: w / t, n: 0, w: 0, N: treeNode() });
}
/* 次に試す手（勝ちやすさの平均＋まだ試していない分） */
function treeStep(N, g, r, root) {
  const K = Cpu.look, c = K.c * Math.sqrt(N.n + 1), v0 = N.n ? N.q / N.n - K.fpu : 0.5; let b = -1, bs = -1e9;
  r.opts.forEach((o, i) => {
    if (o.k === 'man' || K.futile?.(g, r.p, o)) return; const k = K.akey(g, r, o); let a = N.A.get(k); if (!a) { if (root) return; treeOpen(N, g, r); a = N.A.get(k); }
    const s = (a.n ? a.w / a.n : v0) + (c * a.p) / (1 + a.n); if (s > bs) { bs = s; b = i; N.last = a; }
  });
  return b;
}
async function treePick(X, r, ms = Cpu.look.ms || LOOK_MS, live = () => true, tn = Cpu.look.tn) {
  const K = Cpu.look, p = r.p, no = r.opts.findIndex(o => o.k === 'no'), real = r.opts.filter(o => o.k !== 'man').length; if (!X.snap || real < 2 || !K.tacts.includes(r.act)) return Cpu.pick(X, r, 1);
  if (r.act === 'main') { const c = X.tcnt?.r === X.round ? X.tcnt : (X.tcnt = { r: X.round, n: 0 }); if (++c.n > 20) return Math.max(0, no); } // 同じターンに選びすぎない
  /* 前の手を考えた時の枝の続きを使う（同じターンで、新しくわかったことが何もない時だけ） */
  const sig = [p, X.round, X.P[p].deck.length, X.P[1 - p].deck.length, X.P[1 - p].hand.length, X.P.map(P => P.col?.filter(z => z?.up).length ?? P.hearts?.length).join()].join('/'), keep = X.treeKeep, old = keep && keep.sig === sig && keep.at === X.snap.all - 1 ? keep.N : null;
  const root = old?.A ? old : treeNode(), snap = X.snap, r0 = X.round, end = r0 + K.tdeep, h0 = root.n, base = (Math.random() * 1e9) | 0, t0 = performance.now(); X.pure(() => treeOpen(root, X, r));
  if (K.waste && X.pt.k === r.act) for (const [i, o] of r.opts.entries()) if (K.waste.on(o)) { let n = 0; for (let k = 0; k < 3; k++) if (K.waste.bad(X, lookStep(X, p, i, 7919 * (k + 1)), p, o)) n++; if (n > 1) root.A.delete(K.akey(X, r, o)); } // むだな手は試さない（3通りの配り方のうち2回以上むだなら）
  if (!root.A.size) return Math.max(0, no);
  ms *= K.tms?.[r.act] ?? 1; let t = t0, used = 0; // tms … 場面ごとの、使ってよい時間の割合（コストや対象は、出すカードを選ぶ時にも試しているので短め）
  while (used < tn && root.A.size > 1) {
    const g = snap.F.fork(null, rng(snap.F.rand.now())), path = []; let i = 0, N = root, on = true;
    g.io = { ask: q => {
      if (i < snap.L.length) return snap.L[i++]; // 今の場面まで、本物と同じ答えを入れ直す
      if (N === root) { g.sim = 1; const a = treeStep(root, g, q, true), A = root.last, sd = base + A.n; path.push([root, A]); lookDeal(g, p, sd); g.rand = rng(sd ^ 0x5bd1e995); N = A.N; return a; } // どの手にも、同じ配り方を同じ順番で使う（運の差が出ないように）
      if (q.p === p && on && g.round === r0 && path.length < 30 && q.opts.filter(o => o.k !== 'man').length > 1) {
        if (!N.A) { if (N.n < K.exp) { on = false; N.n++; return Cpu.pick(g, q, 1); } N.n = 0; g.pure(() => treeOpen(N, g, q)); }
        const a = g.pure(() => treeStep(N, g, q)); if (a >= 0) { path.push([N, N.last]); N = N.last.N; return a; }
      }
      if (g.round >= end) throw LOOK_STOP; return Cpu.pick(g, q, 1);
    } };
    let v; try { g.resume(); v = lookValue(g, p); } catch (e) { if (e !== LOOK_STOP) throw e; v = treeGuess(g, p) }
    for (const [n, a] of path) { n.n++; n.q += v; a.n++; a.w += v; } used++;
    if (performance.now() - t > 12) { await lookRest(); t = performance.now(); if (!live() || t - t0 > ms) break; } // 画面が止まらないように、少しずつ進める
    if (used % 32 === 0) { const L = [...root.A.values()].sort((a, b) => b.n - a.n), d = performance.now() - t0, rest = Math.min(tn - used, (used * (ms - d)) / d); if (L.length < 2 || L[0].n - L[1].n > rest || (used + h0 >= 256 && L[0].n > (used + h0) * 0.85)) break; } // もう逆転しない・答えがはっきりした
  }
  let bk = null, bn = -1, bN = null; for (const [k, a] of root.A) { const s = a.n + (a.n ? a.w / a.n : a.p) * 0.01; if (s > bn) { bn = s; bk = k; bN = a.N; } }
  X.treeKeep = bN?.A ? { sig, N: bN, at: X.snap.all } : null;
  return r.opts.findIndex(o => o.k !== 'man' && K.akey(X, r, o) === bk);
}
