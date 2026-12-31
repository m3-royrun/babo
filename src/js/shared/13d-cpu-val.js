/* バボカ!!BREAK 対戦シミュレーター — 13d-cpu-val.js
 * CPUの「試合に勝てそうか」の見きわめ（val*）：ターンのはじめの盤面から、試合に勝てる割合を見積もる。先読み（deepRace）が、途中で止めた所の良し悪しをこれで比べる
 *   入力：盤面の数（valSide・valFeat）＋カードがどこにあるか（valZones）。値は 13e-cpu-valnet.js の VALN（CPU同士の対戦から学習。作り方は tools/cpu-train/README.md） */
const VAL_K = ['serve', 'center', 'receive', 'toss', 'attack'];
function valSide(x, ix) {
  const h = x.hand, r = [], t = G.turn === ix, inc = t ? G.inc : null, off = inc ? inc.off : 0;
  let sv = 0, rc = 0, rc2 = 0, ts = 0, at = 0, nc = 0, b1 = 0, b2 = 0, b3 = 0, er = 0, eb = 0, ne = 0;
  const names = [];
  for (const i of h) {
    if (i.c.type === 'event') {
      ne++;
      const ph = evPh(i.c), g = valGain(i.c);
      if (ph.includes('receive')) er += g;
      if (ph.includes('block')) eb += g;
      continue;
    }
    nc++;
    const v = i.c;
    if (v.sv > sv) sv = v.sv;
    if (v.rc > rc) (rc2 = rc), (rc = v.rc);
    else if (v.rc > rc2) rc2 = v.rc;
    if (v.ts > ts) ts = v.ts;
    if (v.at > at) at = v.at;
    const b = v.bl || 0;
    if (b && !names.includes(v.name)) {
      names.push(v.name);
      if (b > b1) (b3 = b2), (b2 = b1), (b1 = b);
      else if (b > b2) (b3 = b2), (b2 = b);
      else if (b > b3) b3 = b;
    }
  }
  r.push(x.taken / 2, x.taken === 2 ? 1 : 0, h.length / 6, h.length < 3 ? 1 : 0, x.deck.length / 20, x.deck.length < 3 ? 1 : 0, x.ev.length / 5, x.drop.length / 15);
  for (const a of VAL_K) r.push(x.court[a].length / 4);
  r.push(nc / 6, ne / 4, sv / 5, rc / 6, rc2 / 6, ts / 5, at / 5, b1 / 5, (b1 + b2 + b3) / 9, er / 4, eb / 4);
  const o = (t ? G.cur.opp : x.pend) || {};
  r.push((o.deb || []).length / 2, (o.ban || []).length / 2, (o.evBan || []).length / 2, o.blockMax != null ? 1 - o.blockMax / 3 : 0, (o.blockFail || 0) / 5, Object.keys(o).length > 3 ? 1 : 0);
  if (inc) {
    const nb = inc.noBlock ? 1 : 0, bl = nb ? 0 : b1 + b2 + b3;
    r.push(off / 6, nb, (rc - off) / 5, rc >= off ? 1 : 0, rc + er >= off ? 1 : 0, (bl - off) / 5, bl >= off ? 1 : 0, bl + eb >= off ? 1 : 0, rc < off && bl < off ? 1 : 0);
  } else r.push(0, 0, 0, 0, 0, 0, 0, 0, 0);
  return r;
}
const valGainC = new Map();
function valGain(c) {
  let g = valGainC.get(c.id);
  if (g === undefined) valGainC.set(c.id, (g = defGain(c)));
  return g;
}
const valFeat = who => [...valSide(G.p[who], who), ...valSide(G.p[who ^ 1], who ^ 1), G.turn === who ? 1 : -1, G.server === who ? 1 : -1, (G.turnNo || 0) / 10, (G.setNo || 1) / 5];
/* カードの場所：場所×1024＋カードの番号 */
function valZones(who) {
  const L = [];
  let z = 0;
  for (const k of [who, who ^ 1]) {
    const x = G.p[k], c = x.court, put = (a, q) => { for (const i of a) L.push(q * 1024 + valIx(i.c)); };
    put(x.hand, z); put(c.serve, z + 1); put(c.center, z + 2); put(c.sides, z + 2); put(c.receive, z + 3); put(c.toss, z + 4); put(c.attack, z + 5); put(x.ev, z + 6); put(x.drop, z + 7); put(x.deck, z + 8); put(x.set, z + 8);
    z += 9;
  }
  return L;
}
/* 値の計算：盤面の数＋カードの場所（カード1枚ごとの値を場所ごとに足す）→ 中間 h → 中間 h2 → 1つ */
function vnetMake(N, sh) {
  const { nd, nc, nz, e, h, h2, s } = N, b = atob(N.w), n = b.length / 2, w = new Float32Array(n), I = nd + nz * e, O1 = nc * e, O2 = O1 + (I + 1) * h, O3 = O2 + (h + 1) * h2, mask = (1 << sh) - 1;
  for (let i = 0; i < n; i++) {
    const v = b.charCodeAt(2 * i) | (b.charCodeAt(2 * i + 1) << 8);
    w[i] = ((v > 32767 ? v - 65536 : v) / 32767) * s[i < O1 ? 0 : i < O2 ? 1 : i < O3 ? 2 : 3];
  }
  const D = new Float32Array(nd * h), Z = new Float32Array(nz * nc * h), B = new Float32Array(h), y = new Float32Array(h);
  for (let a = 0; a < h; a++) {
    const u = O1 + a * (I + 1);
    B[a] = w[u + I];
    for (let j = 0; j < nd; j++) D[j * h + a] = w[u + j];
    for (let z = 0; z < nz; z++) for (let c = 0; c < nc; c++) {
      let t = 0;
      for (let j = 0; j < e; j++) t += w[u + nd + z * e + j] * w[c * e + j];
      Z[(z * nc + c) * h + a] = t;
    }
  }
  return (F, L) => {
    y.set(B);
    for (let k = 0; k < nd; k++) { const v = F[k]; if (v) for (let a = 0, o = k * h; a < h; a++) y[a] += v * D[o + a]; }
    for (const q of L) for (let a = 0, o = ((q >> sh) * nc + (q & mask)) * h; a < h; a++) y[a] += Z[o + a];
    let z = w[O3 + h2];
    for (let q = 0; q < h2; q++) {
      const u = O2 + q * (h + 1);
      let t = w[u + h];
      for (let a = 0; a < h; a++) if (y[a] > 0) t += w[u + a] * y[a];
      if (t > 0) z += w[O3 + q] * t;
    }
    return 1 / (1 + Math.exp(-z));
  };
}
/* カードの番号（VALN.no の何番目か）。学習のあとに出たカードは、数値のいちばん近いカードとみなす */
const valIxC = new Map();
function valIx(c) {
  let r = valIxC.get(c.id);
  if (r !== undefined) return r;
  const no = VALN.no.split(' '), my = c.no || c.id;
  r = no.indexOf(my);
  if (r < 0) {
    const d = x => (x.type !== c.type ? 99 : 0) + ['sv', 'bl', 'rc', 'ts', 'at'].reduce((s, k) => s + Math.abs((c[k] ?? -1) - (x[k] ?? -1)), 0) + (x.aff === c.aff ? 0 : 0.5);
    let b = 1e9;
    for (const x of DB) { const k = no.indexOf(x.no || x.id), v = k < 0 ? 1e9 : d(x); if (v < b) (b = v), (r = k); }
    if (r < 0) r = 0;
  }
  valIxC.set(c.id, r);
  return r;
}
let valNet = null;
const valGuess = who => (valNet ||= vnetMake(VALN, 10))(valFeat(who), valZones(who));
