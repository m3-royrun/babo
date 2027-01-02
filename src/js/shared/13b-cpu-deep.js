/* バボカ!!BREAK 対戦シミュレーター — 13b-cpu-deep.js
 * CPUの判断の本体：候補の手を並べ（deepOpts）、学習した判断（net*）で点をつけ、よさそうな手だけを先読み（deepRace）で比べる
 *   ・コピーを作って裏で進める部品（simClone・simRun）と「ふだんの考え方」は 13-cpu.js、学習した値は 13c-cpu-net.js
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* ---------- 候補の手 ---------- */
function planIds(pl) {
  return pl.type === 'r'
    ? { type: 'r', r: pl.r.u, t: pl.t.u, a: pl.a.u }
    : { type: 'b', list: pl.list.map(i => i.u) };
}
function planFromIds(p, ids) {
  const f = u => p.hand.find(i => i.u === u);
  return ids.type === 'r'
    ? { type: 'r', r: f(ids.r), t: f(ids.t), a: f(ids.a) }
    : { type: 'b', list: ids.list.map(f).filter(Boolean) };
}
/* スキルまで全部うまくいった時に、守りがいくつになりうるか（opt2）。ワンタッチ・ブロックを終わらせるスキルは、数字が足りなくてもよいので 99 */
const DEFMAX = new Map();
function defMax(c, rc) {
  const key = c.id + (rc ? 'r' : 'b');
  let r = DEFMAX.get(key);
  if (r !== undefined) return r;
  r = { n: 0, lo: 0, hi: 99 };
  const sk = skillsOf(c)[0];
  if (sk && sk.kind === 'appear' && (sk.areas.includes(rc ? 'receive' : 'block') || sk.areas.includes('any'))) {
    const b = normT(sk.body), m = b.match(/相手の(?:アタックの|サーブの)?オフェンスポイントが(\d+)(以上|以下)/);
    if (m) m[2] === '以上' ? (r.lo = +m[1]) : (r.hi = +m[1]);
    if (!rc && /ワンタッチ|ブロックフェイズを終了/.test(b)) r.n = 99;
    else for (const x of b.matchAll(rc ? /(?:レシーブポイント|パラメータ1つ)に\+(\d+)/g : /(?:ブロックポイント|パラメータ1つ)に\+(\d+)/g)) r.n += +x[1];
  }
  DEFMAX.set(key, r);
  return r;
}
const defUp = (c, rc, off) => { const r = defMax(c, rc); return off >= r.lo && off <= r.hi ? r.n : 0; };
/* 手札のカードを全部使った時の、守りの上乗せ（引いたあとに使うものもふくむ） */
function handUp(p, ph) {
  let s = 0;
  for (const i of p.hand) {
    const g = defGain(i.c, true);
    if (!g) continue;
    if (i.c.type === 'event') { if (evPh(i.c).includes(ph)) s += g; }
    else { const sk = skillsOf(i.c)[0]; if (sk && sk.kind === 'hand' && (sk.phases.includes(ph) || (ph === 'receive' && sk.phases.includes('draw')))) s += g; }
  }
  return s;
}
/* 数字だけでは足りないが、スキル・イベントで届くかもしれないブロック（1人・2人） */
function blockMore(p, off) {
  if (G.inc && G.inc.noBlock) return [];
  const H = chars(p.hand).filter(i => !validAppear('block', [i]) && !(G.inc && G.inc.blockout != null && i.c.bl <= G.inc.blockout)), up = handUp(p, 'block'), W = cpuW(p), b0 = evBonus(p, 'block'), out = [];
  const pot = i => (pv(i, 'bl') || 0) + defUp(i.c, false, off), sure = s => s.reduce((a, i) => a + (pvE(p, i, 'bl', 'block') || 0), 0) + b0 >= off;
  for (const i of H) if (pot(i) + up >= off && !sure([i])) out.push([i]);
  for (let a = 0; a < H.length; a++) for (let b = 0; b < H.length; b++) {
    if (a === b) continue;
    const s = [H[a], H[b]];
    if (defUp(H[a].c, false, off) + defUp(H[b].c, false, off) < 1 || defUp(H[a].c, false, off) >= 99 || defUp(H[b].c, false, off) >= 99) continue;
    if (a > b && !defUp(H[a].c, false, off)) continue;
    if (pot(H[a]) + pot(H[b]) + up >= off && !sure(s) && !validAppear('block', s)) out.push(s);
  }
  return out.sort((x, y) => x.length - y.length || y.reduce((a, i) => a + pot(i), 0) - x.reduce((a, i) => a + pot(i), 0)).slice(0, W.opt2);
}
/* 同じく、スキル・イベントで届くかもしれないレシーブ（トス・アタックもそろうもの） */
function recvMore(p, off) {
  const up = handUp(p, 'receive'), b0 = evBonus(p, 'receive'), ok = i => pv(i, 'rc') != null && pvE(p, i, 'rc', 'receive') + b0 < off && pv(i, 'rc') + defUp(i.c, true, off) + up >= off;
  if (!p.hand.some(i => isChar(i) && ok(i))) return [];
  const seen = new Set(), out = [];
  for (const x of planReceiveAll(p, 0)) if (!seen.has(x.r.c.id) && ok(x.r)) (seen.add(x.r.c.id), out.push(x));
  return out.slice(0, cpuW(p).opt2);
}
function deepOpts(w) {
  const p = G.p[w.who],
    W = cpuW(p),
    off = G.inc ? G.inc.off : 0,
    cid = u => p.hand.find(i => i.u === u)?.c.id,
    cids = us => us.map(cid).join('|'),
    seen = new Set(),
    opts = [];
  const add = (key, o) => {
    if (opts.length >= W.deepOpts + W.opt2 || seen.has(key)) return;
    seen.add(key);
    opts.push(o);
  };
  if (w.kind === 'servechoice') return [{ a: 'servechoice', v: W.serveFirst !== 0 }, { a: 'servechoice', v: W.serveFirst === 0 }];
  const base = cpuWould();
  if (w.kind === 'mulligan') {
    const all = p.hand,
      k0 = base ? all.filter(i => !base[1].includes(i.u)) : mullKeep(p, W),
      H = chars(all),
      go = keep => add(keep.map(i => i.c.id).sort().join('|'), { a: 'mull', v: all.filter(i => !keep.includes(i)).map(i => i.u) });
    go(k0);
    go([...new Set([...k0, ...H.filter((i, n) => H.findIndex(x => sameName(x.c.name, i.c.name)) === n)])]);
    go(all.slice());
    for (const i of all) go(k0.includes(i) ? k0.filter(x => x !== i) : [...k0, i]);
    go([]);
    return opts;
  }
  if (w.kind === 'choose') {
    const R = planReceiveAll(p, off),
      B = G.inc && G.inc.noBlock ? [] : planBlockAll(p, off),
      r0 = R[0],
      b0 = B[0],
      rk = x => 'r' + cids([x.r.u, x.t.u, x.a.u]),
      bk = x => 'b' + cids(x.list.map(i => i.u)),
      addR = x => x && add(rk(x), { a: 'choose', v: 'receive', plan: planIds({ type: 'r', ...x }) }),
      addB = x => x && add(bk(x), { a: 'choose', v: 'block', plan: planIds({ type: 'b', list: x.list }) }),
      recv = r0 && (off <= 0 || !b0 || r0.sc >= W.recvSc);
    recv ? (addR(r0), addB(b0)) : b0 ? (addB(b0), addR(r0)) : null;
    if (!opts.length) add('n', { a: 'choose', v: base ? base[1] : 'receive' });
    const per = new Map(); // レシーブするキャラがちがう計画を先に
    let nr = 0, nb = 0;
    for (const x of R) {
      const k = x.r.c.id, n = per.get(k) || 0;
      if (n < 2 && nr < W.deepOpts / 2) (per.set(k, n + 1), nr++, addR(x));
    }
    for (const x of B) if (nb++ < W.deepOpts / 2) addB(x);
    if (W.opt2) {
      for (const s of blockMore(p, off)) addB({ list: s });
      for (const x of recvMore(p, off)) addR(x);
    }
    if (!R.length) add('n', { a: 'choose', v: 'receive' });
    return opts;
  }
  if (w.kind === 'appear') {
    const one = i => [i.u],
      lead = w.area === 'toss' || w.area === 'receive';
    let c = [];
    if (w.area === 'serve') c = chars(p.hand).filter(i => pv(i, 'sv') != null).sort((a, b) => pvE(p, b, 'sv', 'serve') - pvE(p, a, 'sv', 'serve')).map(one);
    if (w.area === 'toss') c = planTA(p).map(x => [x.t.u, x.a.u]);
    if (w.area === 'attack') c = chars(p.hand).filter(i => !validAppear('attack', [i])).sort((a, b) => atkVal(b, p) - atkVal(a, p)).map(one);
    if (w.area === 'receive') c = planReceiveAll(p, off).map(x => [x.r.u, x.t.u, x.a.u]);
    if (w.area === 'block') c = planBlockAll(p, off).map(x => x.list.map(i => i.u));
    const mk = us => ({ a: 'appear', v: lead ? [us[0]] : us, us }),
      H1 = u => p.hand.find(i => i.u === u),
      ad = us => !validAppear(w.area, (lead ? [us[0]] : us).map(H1)) && add(lead ? cids(us.slice(0, 2)) : cids(us), mk(us));
    if (base && base[0] === 'appear') {
      const b = lead && c.find(x => x[0] === base[1][0]);
      ad(b || base[1]);
    } else add('no', { a: 'noappear', v: null });
    if (!opts.length) add('no', { a: 'noappear', v: null });
    if (w.area !== 'block' && opts[0].us) {
      const i = p.hand.find(x => x.u === opts[0].us[0]),
        sk = i && skillsOf(i.c)[0];
      if (sk && sk.kind === 'appear' && /(払え|ドロップすれ|置け)ば/.test(normT(sk.body))) add(cids(opts[0].us) + 'x', { ...opts[0], noSk: opts[0].us[0] });
    }
    if (lead) { // 出すキャラがちがうものを先に
      const first = new Set(opts[0].us ? [cid(opts[0].us[0])] : []);
      for (const x of c) if (!first.has(cid(x[0]))) (first.add(cid(x[0])), ad(x));
    }
    for (const x of c) ad(x);
    if (W.opt2 && w.area === 'block') for (const s of blockMore(p, off)) ad(s.map(i => i.u));
    if (W.opt2 && w.area === 'receive') for (const x of recvMore(p, off)) ad([x.r.u, x.t.u, x.a.u]);
    /* 計画（レシーブ・トス・アタック）がそろわなくても出せるキャラと、出さない（手札を残して次のセットへ） */
    /* つながる組み合わせ（c）がある時は、つながらないキャラを候補に入れない（linkOnly。引く・回収する・自分で決めるスキルを持つキャラは別） */
    const lk = i => !W.linkOnly || !c.length || /引|手札に加え|ツーアタック/.test(normT(i.c.text));
    if (w.area === 'receive') for (const i of chars(p.hand)) if (lk(i) && pv(i, 'rc') != null && pvE(p, i, 'rc', 'receive') + evBonus(p, 'receive') + 2 >= off) ad(one(i));
    if (w.area === 'toss') for (const i of chars(p.hand)) if (lk(i) && !validAppear('toss', [i])) ad(one(i));
    if (w.area === 'receive' || w.area === 'block') add('no', { a: 'noappear', v: null });
    return opts;
  }
  if (w.kind === 'free') {
    const b = base || ['pass', null];
    /* 使わなかった手札スキルを、同じフェイズに何度も選ばない */
    const tr = G.cur.tried || {},
      no = a => a !== 'pass' && a !== 'event';
    if (Object.keys(tr).length > 8 || (no(b[0]) && tr[G.phase + b[1]])) return [{ a: 'pass', v: null }];
    const key = (a, u) => (a === 'pass' ? 'pass' : a + (cid(u) || u));
    add(key(b[0], b[1]), { a: b[0], v: b[1] ?? null });
    add('pass', { a: 'pass', v: null });
    for (const i of p.hand) if (evPlayable(p, i) && evSkillOk(i) && !linkWaste(p, i)) add(key('event', i.u), { a: 'event', v: i.u });
    for (const i of handSkills(p)) if (!tr[G.phase + i.u] && !linkWaste(p, i)) add(key('hskill', i.u), { a: 'hskill', v: i.u });
    for (const i of trigSkills(p)) if (!tr[G.phase + i.u] && !linkWaste(p, i)) add(key('tskill', i.u), { a: 'tskill', v: i.u });
    return opts;
  }
  return opts;
}
/* 候補の手を打つ（コピーの中でも、本物の試合でも） */
function deepGo(who, o) {
  if (!SIM && !CPU_DRY && cpuW(G.p[who]).pks) { ACT = { G, g: simCopy(G), who, o, a: [] }; ACT_ON = true; } // 途中の選択の先読み（pks）のため
  const q = G.p[who],
    f = u => q.hand.find(i => i.u === u),
    cur = G.cur;
  if (cur) cur.noSk = o.noSk || null;
  if (o.plan) cur.plan = planFromIds(q, o.plan);
  if (o.us && o.us.length > 1 && G.wait.area === 'toss') cur.plan = { type: 'r', ...(cur.plan || {}), t: f(o.us[0]), a: f(o.us[1]) };
  if (o.us && o.us.length > 2 && G.wait.area === 'receive') cur.plan = { type: 'r', r: f(o.us[0]), t: f(o.us[1]), a: f(o.us[2]) };
  if (G.wait.kind === 'free' && o.a !== 'pass') {
    cur.cpuN = cur.cpuN || {};
    cur.cpuN[G.phase] = (cur.cpuN[G.phase] || 0) + 1;
    (cur.tried = { ...(cur.tried || {}) })[G.phase + o.v] = 1;
  }
  try {
    return act(o.a, o.v);
  } finally {
    ACT_ON = false;
  }
}
/* ---------- 先読み（deep） ----------
 * 手の候補を裏で進めて比べる（valT ターン先の盤面から、試合に勝てそうかを見きわめる。「普通」は、いまのセットを取れた割合）。
 *   ・学習した判断の見積もり（手札・山札・ガッツ・イベントエリア・ドロップの残りと、試合の勝ちにつながるか）を、はじめの点として足す
 *   ・はじめは全部の候補を少しずつ試し、悪い候補から外して、残った候補をくわしく試す
 *   ・手の途中の選択（何を捨てるか・どのガッツを払うか・使うかどうか）は、学習した判断（netItems）を、下の pks でさらに先読みして決める */
/* 裏の試合で、次のターンが始まった時に呼ばれる（08-engine.js の beginTurn）。決めたターン数だけ進んだか、セットが終わったら、そこで見きわめる */
function simTurn() {
  if (TREE && --TREE.left <= 0) TREE = null; // 手順の先読みは trT ターン先まで
  if (SIM.left > 0 && (SIM.set !== G.setNo || --SIM.left <= 0) && SIM.val === null) SIM.val = valGuess(SIM.who);
}
/* 候補ごとに裏で進めて、点の平均で比べる。悪い候補から半分ずつ外す（どの候補にも同じ乱数の並びを使う）
 *   val … 1：valT ターン先（かセットの終わり）で止めて、試合に勝てそうかの見きわめ（0〜1）が点／0：セットの終わりまで進めて、取れたら1点 */
async function deepRace(real, w, L, W) {
  const who = w.who,
    V = W.val,
    setNo = real.setNo,
    before = real.p[who].taken,
    base = Math.floor(Math.random() * 1e9),
    t0 = performance.now(),
    N = V ? W.valN : W.deepN,
    prior = V ? W.valPrior : W.deepPrior,
    p0 = L.reduce((s, x) => s + x.pr, 0) / L.length;
  let alive = L.slice(),
    used = 0,
    n = W.deepMin;
  for (;;) {
    for (let k = Math.min(...alive.map(x => x.n)); k < n && (k < 4 || performance.now() - t0 < W.deepMs); k++)
      for (const x of alive) {
        if (x.n > k) continue;
        const r = await simRun(simClone(real, who, rng(base + k)), {
          rnd: rng(base + k + 7777),
          first: () => deepGo(who, x.o),
          who,
          turns: V ? W.valT : 0,
          stop: V ? y => !!y.over : y => y.setNo !== setNo || !!y.over,
        });
        /* 先読みの途中で本物の試合が変わっていたら（中断・終了など）やめる */
        if (G !== real || G.wait !== w) return null;
        x.n++;
        used++;
        x.w += V ? (r.val ?? (r.g.over ? (r.g.over.winner === who ? 1 : 0) : 0.5)) : r.g.p[who].taken > before ? 1 : 0;
      }
    /* はじめの点：val の時は、点の平均に、学習した判断の差だけを足す（ものさしがちがうため） */
    const m = L.reduce((s, x) => s + x.w, 0) / Math.max(1, L.reduce((s, x) => s + x.n, 0)),
      pr = x => (V ? m + (x.pr - p0) * W.valK : x.pr),
      val = x => (x.w + pr(x) * prior) / (x.n + prior) + (V ? W.prW * (x.pr - p0) : 0); // prW … 学習した判断の見積もりを、読んだ回数によらず足す分
    alive.sort((a, b) => val(b) - val(a) || a.i - b.i);
    if (used >= N || performance.now() - t0 > W.deepMs) return alive[0];
    if (alive.length > 2) alive = alive.slice(0, Math.max(2, Math.ceil(alive.length / 2)));
    n = Math.ceil(n * 1.6);
  }
}
/* ---------- 手順をまるごと試す先読み（tree） ----------
 * 先読みの1回ごとに、trT ターン先までの自分と相手の手（と途中の選択）を、それまでの結果が良かった枝を多めに選びながら打ち、そのあとは学習した判断で進めて、valT ターン先で見きわめる。
 * 相手の手札と山札が見えている（see）ので、同じ手順なら同じカードを引き、枝の点が意味を持つ
 *   節 … ここまでに打った手の並び（カードの番号で見分ける）。引いたカードで手が変わるので、その時に打てる手の中から選ぶ
 *   枝の点 … これまでの平均＋ tc × 学習した判断の割合 × √（節の回数）／（1＋枝の回数） */
let TREE = null;
const optKey = (p, o) => {
  const id = u => (u == null ? '' : p.hand.find(i => i.u === u)?.c.id || u), pl = o.plan;
  return o.a + ':' + (pl ? (pl.type === 'r' ? 'r' + id(pl.r) : 'b' + pl.list.map(id).join('+')) : Array.isArray(o.v) ? o.v.map(id).join('+') : typeof o.v === 'number' ? id(o.v) : String(o.v)) + (o.noSk ? 'x' : '');
};
function treePick(kind, keys, prior, W) {
  const T = TREE, k = T.path + '#' + kind;
  let N = T.m.get(k);
  if (!N) T.m.set(k, (N = { n: 0, w: 0, o: new Map() }));
  let miss = false;
  for (const q of keys) if (!N.o.has(q)) miss = true;
  if (miss) {
    const y = prior(), mx = Math.max(...y), e = y.map(v => Math.exp((v - mx) / W.tT)), z = e.reduce((a, b) => a + b, 0);
    keys.forEach((q, i) => { if (!N.o.has(q)) N.o.set(q, { n: 0, w: 0, p: e[i] / z }); });
  }
  const mean = N.n ? N.w / N.n : 0.5, sq = Math.sqrt(N.n + 1);
  let b = 0, bv = -1e9;
  keys.forEach((q, i) => {
    const e = N.o.get(q), v = (e.n ? e.w / e.n : mean - W.tF) + (W.tc * e.p * sq) / (1 + e.n);
    if (v > bv) (bv = v), (b = i);
  });
  T.log.push([N, N.o.get(keys[b]), T.who]);
  T.path = k + '>' + keys[b];
  return b;
}
function treeStep(w) {
  const p = G.p[w.who], W = cpuW(p), all = deepOpts(w), L = [], ks = [];
  for (const o of all) { const k = optKey(p, o); if (!ks.includes(k)) ks.push(k), L.push(o); }
  if (!L.length) return act('pass');
  if (L.length === 1) return deepGo(w.who, L[0]);
  TREE.who = w.who;
  const i = treePick(netKind(w), ks, () => { const h = netBase(netState(w.who, netKind(w))); return L.map((o, k) => netVal(h, netAct(w, o, p, k === 0)) + (k ? 0 : NET.bias)); }, W);
  return deepGo(w.who, L[i]);
}
/* 途中の選択の枝 */
function treePk(who, items, base, r, min, max, mode) {
  const W = cpuW(G.p[who]), O = pkOpts(items, r, base, min, max, mode, W);
  if (O.length < 2) return r;
  const ks = O.map(L => L.map(k => { const v = items[k].val; return v && v.c ? v.c.id + '|' + whereIs(v) : v && v.label ? v.label : String(v); }).sort().join());
  TREE.who = who;
  const i = treePick('pk', ks, () => { const q = O.every(o => o.length === 1) && netPickX(who, items, base, mode); if (!q) return O.map((_, k) => (k ? -0.3 : 0)); const h = netBase(q.S); return O.map((o, k) => netVal(h, q.Xs[o[0]]) + (k ? 0 : NET.bias)); }, W);
  return O[i].map(k => items[k].val);
}
async function treeSearch(w, W) {
  const real = G, who = w.who, p = G.p[who], T = { m: new Map(), path: '', log: [] }, base = Math.floor(Math.random() * 1e9), t0 = performance.now(), L = [], ks = [], kind = netKind(w);
  for (const o of deepOpts(w)) { const k = optKey(p, o); if (!ks.includes(k)) ks.push(k), L.push(o); }
  if (L.length < 2) return { o: L[0] || { a: 'pass', v: null } };
  const h = netBase(netState(who, kind)), y = L.map((o, k) => netVal(h, netAct(w, o, p, k === 0)) + (k ? 0 : NET.bias));
  let n = 0;
  for (; n < W.treeN && (n < 8 || performance.now() - t0 < W.deepMs); n++) {
    T.path = ''; T.log = []; T.left = W.trT; T.who = who; TREE = T;
    const i = treePick(kind, ks, () => y, W), a = T.log[0][1], sd = base + a.n; // どの手にも、同じ配り方を同じ順番で使う
    TREE = null;
    const r = await simRun(simClone(real, who, rng(sd)), { rnd: rng(sd + 7777), first: () => { TREE = T; deepGo(who, L[i]); }, who, turns: W.valT, stop: y => !!y.over });
    TREE = null;
    if (G !== real || G.wait !== w) return null;
    const v = r.val ?? (r.g.over ? (r.g.over.winner === who ? 1 : 0) : 0.5);
    for (const [N, e, q] of T.log) { const u = q === who ? v : 1 - v; N.n++; N.w += u; e.n++; e.w += u; }
  }
  const N = T.m.get('#' + kind), R = ks.map((k, i) => ({ o: L[i], e: N.o.get(k) })).sort((a, b) => b.e.n - a.e.n || b.e.w / b.e.n - a.e.w / a.e.n);
  /* いちばん多く試した手。回数が近ければ、平均の良いほう */
  return R.filter(x => x.e.n >= R[0].e.n * 0.7).sort((a, b) => b.e.w / b.e.n - a.e.w / a.e.n)[0];
}
async function cpuDeep(w) {
  if (w.deep) return; // この場面は、もう考えている
  w.deep = true;
  eyeTurn(w.who); // このターン、相手の手札が見えるか
  const real = G;
  try {
    await cpuDeep0(w);
  } catch (e) {
    ERRLOG.push('CPUの先読みのエラー：' + (e && e.message));
    if (G === real && G.wait === w) netStep(w);
  }
}
async function cpuDeep0(w) {
  const real = G,
    who = w.who,
    p = G.p[who],
    W = cpuW(p),
    opts = deepOpts(w);
  let L = opts.map((o, i) => ({ o, i, n: 0, w: 0, pr: 0.5 }));
  /* 学習した判断の見積もり（勝てる割合）を、はじめの点として使い、点の低い候補は外す */
  if (W.net && L.length > 1) {
    const h = netBase(netState(who, netKind(w)));
    for (const x of L) x.pr = 1 / (1 + Math.exp(-netVal(h, netAct(w, x.o, p, !x.i)) - (x.i ? 0 : NET.bias)));
    L.sort((a, b) => b.pr - a.pr);
    L = L.filter((x, k) => k < (W.val ? W.valTop : W.deepTop) && x.pr > L[0].pr - (W.val ? W.valGap : W.deepGap));
  }
  if (L.length < 2) return deepGo(who, L.length ? L[0].o : { a: 'pass', v: null });
  if (w.kind === 'choose' && !p.cpuW && view === 'game') toast('CPUが考え中…');
  const best = W.tree && (W.blindTree || p.eye !== 0) ? await treeSearch(w, W) : await deepRace(real, w, L, W);
  if (best && G === real && G.wait === w) deepGo(who, best.o);
}

/* ---------- 学習した判断（net） ----------
 * 盤面と「この手」から、勝てる割合を見積もる小さなネットワーク。CPU同士の対戦から学習した値（NET）を使う
 *   入力：カードの集まり（自分の手札・コート・ガッツ・イベントエリア・ドロップ・デッキの中身、相手の見えているカード・デッキの中身、この手で使うカード）と、枚数・点数などの数字 */
let NET_REC = null, /* 学習用：選んだ手の入力を渡す（tools/cpu-train） */
  NET_EPS = 0, /* 学習用：この割合で、わざとほかの手を試す */
  CUR_SELF = null; /* いま使っているスキルのカード */
const NZ = 25, NC = 24, NE = 16, ND = 80,
  NZS = [0.3, 1, 0.6, 1, 1, 1, 0.12, 0.25, 0.12, 0.08, 1, 0.6, 1, 1, 1, 0.12, 0.25, 0.12, 0.08, 1, 1, 1, 0.7, 1, 1],
  NKIND = ['servechoice', 'mulligan', 'choose', 'serve', 'receive', 'block', 'toss', 'attack', 'f:serve', 'f:block', 'f:draw', 'f:receive', 'f:toss', 'f:attack', 'pick', 'ask'];
/* カードの特徴（NC 個）：学習した NE 個＋カードの数値。はじめて見る番号のカードは、数値だけで見積もる */
const NROW = [],
  netIx = new Map();
function nIx(c) {
  let r = netIx.get(c.id);
  if (r !== undefined) return r;
  const no = c.no || c.id,
    k = 'no:' + no;
  r = netIx.get(k);
  if (r === undefined) {
    const v = new Float32Array(NC),
      e = NET.idx[no],
      q = x => (c.type === 'event' ? 0 : (c[x] ?? -1) / 4);
    if (e !== undefined) for (let j = 0; j < NE; j++) v[j] = NET.E[e * NE + j];
    v.set([q('sv'), q('bl'), q('rc'), q('ts'), q('at'), c.type === 'event' ? 1 : 0, String(c.text || '').replace(/[-\s]/g, '') ? 1 : 0, posSet(c).includes('Li') ? 1 : 0], NE);
    r = NROW.push(v) - 1;
    netIx.set(k, r);
  }
  netIx.set(c.id, r);
  return r;
}
/* 盤面の入力 */
function netState(who, kind) {
  const p = G.p[who],
    q = G.p[who ^ 1],
    Z = new Array(19),
    d = new Float32Array(ND),
    inc = G.inc,
    ix = a => a.map(i => nIx(i.c)),
    one = a => (a.length ? [nIx(a[a.length - 1].c)] : []);
  const side = (x, z, k) => {
    const c = x.court;
    Z[z] = one(c.serve);
    Z[z + 1] = [...one(c.center), ...ix(c.sides)];
    Z[z + 2] = one(c.receive);
    Z[z + 3] = one(c.toss);
    Z[z + 4] = one(c.attack);
    const g = [];
    let n = 0;
    for (const a of ALLA) {
      const s = c[a];
      for (let j = 0; j < s.length - 1; j++) g.push(nIx(s[j].c));
      d[k + 5 + n++] = Math.max(0, s.length - 1) / 6;
    }
    Z[z + 5] = g;
    Z[z + 6] = ix(x.ev);
    Z[z + 7] = ix(x.drop);
    d[k] = x.taken / 2;
    d[k + 1] = x.set.length / 2;
    d[k + 2] = x.hand.length / 6;
    d[k + 3] = x.deck.length / 20;
    d[k + 4] = x.deck.length < 3 ? 1 : 0;
    d[k + 10] = x.ev.length / 5;
    d[k + 11] = x.drop.length / 15;
  };
  Z[0] = ix(p.hand);
  side(p, 1, 0);
  Z[9] = [];
  side(q, 10, 12);
  Z[18] = [];
  const ki = NKIND.indexOf(kind);
  if (ki >= 0) d[24 + ki] = 1;
  if (inc) {
    d[40] = inc.off / 5;
    d[41] = inc.noBlock ? 1 : 0;
    d[42] = inc.off >= 5 ? 1 : 0;
    d[43] = inc.off >= 7 ? 1 : 0;
  }
  const ph = G.phase;
  if (ph === 'block' || ph === 'receive') {
    const v = curDef() || 0,
      o = inc ? inc.off : 0;
    d[44] = (v - o) / 5;
    d[45] = v >= o ? 1 : 0;
  }
  if (ph === 'serve' || ph === 'attack' || ph === 'toss') d[46] = ((ph === 'toss' ? pv(topOf(p.court.toss), 'ts') : curOff()) || 0) / 5;
  d[47] = (G.turnNo || 0) / 10;
  d[48] = G.turn === who ? 1 : 0;
  d[49] = G.server === who ? 1 : 0;
  d[50] = p.pend && Object.keys(p.pend).length > 3 ? 1 : 0;
  d[51] = q.hand.length <= 2 ? 1 : 0;
  return { Z, d, who };
}
const netKind = w => (w.kind === 'appear' ? w.area : w.kind === 'free' ? 'f:' + G.phase : w.kind);
/* 手の入力（盤面に足す分）：A[0]〜A[5] … 19〜24 番のカード、f … 数字 [場所, 値] */
function netAct(w, o, p, isBase) {
  const A = [[], [], [], [], [], []],
    f = [],
    H = u => p.hand.find(i => i.u === u),
    off = G.inc ? G.inc.off : 0,
    add = (z, i) => i && A[z].push(nIx(i.c));
  if (isBase) f.push([52, 1]);
  const pl = o.plan || null,
    us = o.us || (o.a === 'appear' ? o.v : null);
  let r, t, a, bl;
  if (pl && pl.type === 'r') (r = H(pl.r)), (t = H(pl.t)), (a = H(pl.a));
  if (pl && pl.type === 'b') bl = pl.list.map(H);
  if (us && w.kind === 'appear') {
    if (w.area === 'receive') (r = H(us[0])), (t = H(us[1])), (a = H(us[2]));
    if (w.area === 'toss') (t = H(us[0])), (a = H(us[1]));
    if (w.area === 'attack') a = H(us[0]);
    if (w.area === 'block') bl = us.map(H);
    if (w.area === 'serve') {
      r = H(us[0]);
      f.push([53, (pvE(p, r, 'sv', 'serve') || 0) / 5]);
    }
  }
  if (w.area !== 'serve' && r) f.push([54, ((pvE(p, r, 'rc', 'receive') || 0) - off) / 5]);
  const tv = t ? pvE(p, t, 'ts', 'toss') || 0 : w.area === 'attack' ? pv(topOf(p.court.toss), 'ts') || 0 : 0;
  if (t || a) f.push([55, (tv + (a ? Math.max(0, atkVal(a, p, t || null)) : 0)) / 5]);
  if (bl) {
    const s = bl.reduce((x, i) => x + (i ? pvE(p, i, 'bl', 'block') || 0 : 0), 0);
    f.push([56, (s - off) / 5], [57, bl.length / 3]);
  }
  add(0, r);
  add(1, t);
  add(2, a);
  if (bl) for (const i of bl) add(3, i);
  if (o.a === 'choose') f.push([o.v === 'block' ? 58 : 59, 1]);
  if (o.a === 'noappear') f.push([60, 1]);
  if (o.noSk) f.push([61, 1]);
  if (o.a === 'pass') f.push([62, 1]);
  if (o.a === 'event' || o.a === 'hskill') add(4, H(o.v));
  if (o.a === 'tskill') f.push([63, 1]);
  if (o.a === 'mull') {
    for (const u of o.v) add(5, H(u));
    f.push([64, o.v.length / 6]);
  }
  if (o.a === 'servechoice') f.push([65, o.v ? 1 : -1]);
  return { A, f };
}
/* 計算。盤面の分は1回だけ、手の分を足して比べる。カード1枚が場所 z にある時の分は、いちど計算したら控えておく */
const netT = [];
function netCard(z, i) {
  const k = i * NZ + z;
  let r = netT[k];
  if (r) return r;
  const { H1, W1 } = NET,
    v = NROW[i],
    s = NZS[z];
  r = netT[k] = new Float32Array(H1);
  for (let j = 0; j < NC; j++) {
    const x = v[j] * s;
    if (x !== 0) for (let h = 0, o = (z * NC + j) * H1; h < H1; h++) r[h] += x * W1[o + h];
  }
  return r;
}
/* デッキの中身の分（デッキは試合中に変わらないので、1回だけ計算する） */
const netDk = new WeakMap();
function netDeck(p, z) {
  let m = netDk.get(p.deckCards);
  if (!m) netDk.set(p.deckCards, (m = {}));
  if (m[z]) return m[z];
  const v = (m[z] = new Float32Array(NET.H1));
  for (const id in p.deckCards) {
    const c = card(id);
    if (!c) continue;
    const e = netCard(z, nIx(c));
    for (let j = 0; j < v.length; j++) v[j] += e[j] * p.deckCards[id];
  }
  return v;
}
function netBase(S) {
  const { H1, W1, b1 } = NET,
    h = new Float32Array(H1);
  h.set(b1);
  const add = v => {
    for (let k = 0; k < H1; k++) h[k] += v[k];
  };
  for (let z = 0; z < 19; z++) {
    if (z === 9 || z === 18) add(netDeck(G.p[z === 9 ? S.who : S.who ^ 1], z));
    else for (const i of S.Z[z]) add(netCard(z, i));
  }
  for (let j = 0; j < ND; j++) {
    const x = S.d[j];
    if (x !== 0) for (let k = 0, o = (NZ * NC + j) * H1; k < H1; k++) h[k] += x * W1[o + k];
  }
  return h;
}
const netTmp = { h: null, g: null };
function netVal(h0, X) {
  const { H1, H2, W1, W2, b2, W3, b3 } = NET,
    h = netTmp.h && netTmp.h.length === H1 ? netTmp.h : (netTmp.h = new Float32Array(H1));
  h.set(h0);
  for (let z = 0; z < 6; z++)
    for (const i of X.A[z]) {
      const v = netCard(19 + z, i);
      for (let k = 0; k < H1; k++) h[k] += v[k];
    }
  for (const [j, x] of X.f) for (let k = 0, o = (NZ * NC + j) * H1; k < H1; k++) h[k] += x * W1[o + k];
  let y = b3[0];
  for (let m = 0; m < H2; m++) {
    let v = b2[m];
    for (let k = 0, o = m * H1; k < H1; k++) if (h[k] > 0) v += h[k] * W2[o + k];
    if (v > 0) y += v * W3[m];
  }
  return y;
}
function netPick(S, Xs) {
  const h = netBase(S);
  let j = 0,
    b = -1e9;
  const vs = Xs.map((X, k) => {
    const v = netVal(h, X) + (k ? 0 : NET.bias);
    if (v > b) (b = v), (j = k);
    return v;
  });
  const top = j;
  if (NET_EPS && Math.random() < NET_EPS) j = Math.floor(Math.random() * Xs.length);
  if (NET_REC) NET_REC(S, [Xs[j]], vs[top], vs[top] - vs[j] < 0.03);
  return j;
}
/* 学習した判断だけで手を決める（先読みの中・自己テストなど） */
function netStep(w) {
  if (TREE && SIM) return treeStep(w);
  const p = G.p[w.who],
    L = deepOpts(w);
  if (!L.length) return act('pass');
  if (L.length === 1) return deepGo(w.who, L[0]);
  const S = netState(w.who, netKind(w)),
    j = netPick(S, L.map((o, k) => netAct(w, o, p, k === 0)));
  return deepGo(w.who, L[j]);
}
/* 手の途中の選択（捨てるカード・払うガッツ・使うかどうか）の入力。学習した判断で選ばないものは null */
function netPickX(who, items, base, mode) {
  const isCard = items.every(x => x.val && x.val.c),
    isBool = !isCard && items.length === 2 && items.every(x => typeof x.val === 'boolean'),
    isArea = !isCard && !isBool && items.every(x => ALLA.includes(x.val));
  if (!isCard && !isBool && !isArea) return null;
  if (typeof mode === 'object' && (mode.order || (mode.cpuVal !== undefined && !isBool))) return null;
  if (typeof mode === 'object' ? mode.uniq : mode === 'uniq') return null;
  if (isCard && new Set(items.map(x => x.val.c.id)).size < 2) return null;
  const p = G.p[who],
    S = netState(who, isBool ? 'ask' : 'pick'),
    worst = (typeof mode === 'object' ? mode.mode : mode) === 'worst',
    Xs = items.map(x => {
      const A = [[], [], [], [], CUR_SELF ? [nIx(CUR_SELF.c)] : [], isCard ? [nIx(x.val.c)] : []],
        f = [[worst ? 66 : 67, 1]];
      if (base.includes(x.val)) f.push([52, 1]);
      if (isBool) f.push([68, x.val ? 1 : -1]);
      if (isArea) f.push([72 + ALLA.indexOf(x.val), 1]);
      if (isCard) {
        if (p.hand.includes(x.val)) f.push([69, 1]);
        else if (p.drop.includes(x.val)) f.push([70, 1]);
        else if (ALLA.some(a => p.court[a].includes(x.val))) f.push([71, 1]);
      }
      return { A, f };
    });
  return { S, Xs, one: isBool || isArea };
}
function netItems(who, items, base, mode) {
  if (base.length < 1) return base;
  const q = netPickX(who, items, base, mode);
  if (!q) return base;
  const { S, Xs } = q;
  if (base.length === 1 || q.one) return [items[netPick(S, Xs)].val];
  /* 2枚以上：点の高い順に同じ枚数 */
  const n = base.length, h = netBase(S), v = Xs.map(X => netVal(h, X)), ord = items.map((x, k) => k).sort((a, b) => v[b] - v[a]);
  if (NET_EPS && Math.random() < NET_EPS) ord.unshift(ord.splice(Math.floor(Math.random() * ord.length), 1)[0]);
  if (NET_REC) NET_REC(S, ord.slice(0, n).map(k => Xs[k]), Math.max(...v), v[ord[0]] === Math.max(...v));
  return ord.slice(0, n).map(k => items[k].val);
}
/* ---------- 途中の選択の先読み（pks） ----------
 * 手を打つ直前の盤面（ACT.g）を控えておき、同じ手を、そこまでの選択（ACT.a）も同じにして裏で打ち直す。選ぶ場面に来たら、見えないカードを配り直して、選び方ごとに先を読む */
let ACT = null, SCR = null, ACT_ON = false;
/* 先読みの写しで、who から見えないカード（相手の手札・お互いのデッキとセットカード）を配り直す。keep … いま見えているカードは動かさない */
function simHide(g, who, rnd, keep) {
  const see = cpuW(g.p[who]).see, blind = see && g.p[who].eye === 0;
  if (see && !blind) return;
  const mix = zs => {
    const pos = [];
    for (const z of zs) for (let k = 0; k < z.length; k++) if (!keep.has(z[k])) pos.push([z, k]);
    for (let k = pos.length - 1; k > 0; k--) {
      const j = Math.floor(rnd() * (k + 1)), [a, x] = pos[k], [b, y] = pos[j], t = a[x];
      a[x] = b[y];
      b[y] = t;
    }
  };
  const me = g.p[who], op = g.p[who ^ 1];
  mix([op.hand, op.deck, op.set]);
  if (!see) mix([me.deck, me.set]);
}
/* 選び方の候補（items の番号の組） */
function pkOpts(items, r, base, min, max, mode, W) {
  const ix = L => L.map(v => items.findIndex(x => x.val === v)), out = [], seen = new Set();
  const key = L => L.map(k => { const v = items[k].val; return v && v.c ? v.c.id + '|' + whereIs(v) : String(v); }).sort().join();
  const add = L => { if (L.some(k => k < 0) || L.length < min || L.length > max || out.length >= W.pkTop) return; const k = key(L); if (!seen.has(k)) (seen.add(k), out.push(L)); };
  add(ix(r));
  add(ix(base));
  if (typeof mode === 'object' && mode.order) return out;
  const uq = mode === 'uniq' || (typeof mode === 'object' && mode.uniq);
  if (max === 1 || r.length <= 1) {
    if (min === 0) add([]);
    for (let k = 0; k < items.length; k++) add([k]);
  } else if (!uq) {
    const R = ix(r);
    for (let k = 0; k < items.length; k++) if (!R.includes(k)) for (let j = R.length - 1; j >= 0; j--) add(R.map((x, q) => (q === j ? k : x)));
  }
  return out;
}
const pkSig = items => items.length + ':' + items.map(x => (x.val && x.val.c ? x.val.u : String(x.val && x.val.label || x.val))).join();
/* 先読みの中：控えた選択をなぞり、いま考えている場面に来たら、候補を入れる */
function pkReplay(items) {
  const s = SCR;
  if (s.i < s.a.length) {
    const L = s.a[s.i++];
    if (L.some(k => k >= items.length)) { s.bad = true; SCR = null; return []; }
    return L.map(k => items[k].val);
  }
  SCR = null;
  s.hit = true;
  if (pkSig(items) !== s.sig) { s.bad = true; return []; }
  simHide(G, s.who, s.rnd, new Set(items.map(x => x.val)));
  return s.o.map(k => items[k].val);
}
async function pkSearch(who, items, opts, W) {
  const real = G, act = ACT, sig = pkSig(items), d0 = SK_DEPTH, src0 = SK_SRC.slice(), L = opts.map((o, i) => ({ o, i, n: 0, w: 0 })), base = Math.floor(Math.random() * 1e9);
  const t0 = performance.now();
  let al = L, bad = false;
  out: for (const [from, to] of W.pkR) {
    for (let k = from; k < to && (k < 4 || performance.now() - t0 < W.pkMs); k++) for (const x of al) {
      const g = simCopy(act.g), s = { a: act.a, i: 0, o: x.o, sig, who, rnd: rng(base + k) };
      for (const p of g.p) p.cpu = true;
      Object.assign(g, { mode: 'cvc', fast: true, pause: false, picking: false, showLog: false, switchTo: null });
      g.p[who ^ 1].cpuW = g.p[who].cpuW = W;
      SK_DEPTH = 0; SK_SRC.length = 0;
      const r = await simRun(g, { rnd: rng(base + k + 7777), first: () => { SCR = s; deepGo(act.who, act.o); }, who, turns: W.valT, stop: y => !!y.over });
      SCR = null;
      if (G !== real) return null;
      if (s.bad || !s.hit) { bad = true; break out; }
      x.n++;
      x.w += r.val ?? (r.g.over ? (r.g.over.winner === who ? 1 : 0) : 0.5);
    }
    if (performance.now() - t0 > W.pkMs) break;
    al = al.slice().sort((a, b) => b.w / b.n - a.w / a.n).slice(0, 2);
  }
  SK_DEPTH = d0; SK_SRC.length = 0; SK_SRC.push(...src0);
  return bad ? null : L;
}
/* 本物の試合で、CPUが途中の選択をする時（09-skill-base.js の cpuPickN から） */
function pkReal(who, items, base, r, min, max, mode) {
  const W = cpuW(G.p[who]), act = ACT, rec = L => { act.a.push(L); return L.map(k => items[k].val); }, ix = L => L.map(v => items.findIndex(x => x.val === v));
  if (!act || act.G !== G) return r;
  const opts = W.pks && !act.bad ? pkOpts(items, r, base, min, max, mode, W) : [];
  if (opts.length < 2) return rec(ix(r));
  /* 学習した判断の見積もりも足して比べる（pkW）。学習した判断で選ばないものは、いまの選び方を少しだけ優先 */
  const q = netPickX(who, items, base, mode), pr = opts.map((_, i) => (i ? 0 : W.pkW * 0.05));
  if (q && opts.every(o => o.length === 1)) {
    const h = netBase(q.S);
    opts.forEach((o, i) => (pr[i] = W.pkW / (1 + Math.exp(-netVal(h, q.Xs[o[0]]) - (i ? 0 : NET.bias)))));
  }
  return pkSearch(who, items, opts, W).then(L => {
    if (G !== act.G) return r;
    if (!L) { act.bad = true; return rec(ix(r)); }
    return rec(L.slice().sort((a, b) => b.w / b.n + pr[b.i] - a.w / a.n - pr[a.i] || a.i - b.i)[0].o);
  });
}
