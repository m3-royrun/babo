/* 氷点 — engine.js：ルールの本体（画面とは独立。画面なしの自動プレイでも同じものを使う）。カードや敵の一覧は data.js（HD）
 * 冒険のようす S はただのデータ（JSON にして保存し、途中から続けられる）。乱数も S.r に入っている
 * 進め方：Hy.act(S, 手) が S を書きかえ、起きたことの一覧（演出用）を返す。できない手は null
 * 温度（-10〜10）：寒いと氷、暑いと火、0度のあたりは風が強い。行きすぎると自分もダメージ
 * かけ合わせ：ちがう種類のカードを続けて使うと、おまけの効果（HD.CB）。1つの番に、同じ組み合わせは1回だけ
 *   ±4度から +2（寒いと積雪がへらない・暑いと積雪がとける） ／ ±7度から +4 で、番の終わりに2ダメージ ／ ±10度 +6 で、番の終わりに5ダメージ ／ -1〜1度 風+2 */
const Hy = (() => {
  const { TYPE, C, R, I, K, M, H, LV, MOD, EV, AC } = HD;
  const CB = HD.CB, pairOf = (a, b) => (!a || !b || a === b || a === 'z' || b === 'z' ? '' : ['i', 's', 'w', 'f'].filter(t => t === a || t === b).join(''));
  const TMAX = 10, TMIN = -10, HAND = 10, LAYERS = 10, VER = 2;
  const POOL = Object.keys(C).filter(k => C[k].r > 0 && C[k].r < 9), LOCKED = POOL.filter(k => C[k].lk).sort((a, b) => C[a].lk - C[b].lk);
  const card = c => { const b = C[c.id]; return c.up ? { ...b, ...b.up, n: b.n + '＋' } : b; };

  /* ---------- 乱数 ---------- */
  const rnd = S => { S.r = (S.r + 0x6d2b79f5) | 0; let t = Math.imul(S.r ^ (S.r >>> 15), 1 | S.r); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const int = (S, a, b) => a + Math.floor(rnd(S) * (b - a + 1)), pick = (S, L) => L[Math.floor(rnd(S) * L.length)];
  const shuf = (S, L) => { for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(rnd(S) * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } return L; };

  /* ---------- 山道 ---------- */
  function makeMap(S) {
    const P = [];
    for (let l = 0; l < LAYERS; l++) { const cs = l === 0 || l === LAYERS - 1 ? [0, 1, 2] : rnd(S) < 0.5 ? [0, 1, 2] : shuf(S, [0, 1, 2]).slice(0, 2).sort(); P.push([0, 1, 2].map(c => (cs.includes(c) ? { k: 'fight', to: [] } : null))); }
    for (let l = 0; l < LAYERS; l++) for (const [c, n] of P[l].entries()) if (n) {
      const x = rnd(S), early = l < 3; n.k = l === 0 ? 'fight' : l === LAYERS - 1 ? 'rest' : l === 5 ? 'relic' : early ? (x < 0.62 ? 'fight' : x < 0.88 ? 'event' : 'shop') : x < 0.44 ? 'fight' : x < 0.6 ? 'event' : x < 0.78 ? 'elite' : x < 0.9 ? 'shop' : 'rest';
      if (l < LAYERS - 1) { n.to = [0, 1, 2].filter(d => P[l + 1][d] && Math.abs(d - c) <= 1); if (!n.to.length) n.to = [0, 1, 2].filter(d => P[l + 1][d]).slice(0, 1); }
    }
    for (let l = 1; l < LAYERS; l++) P[l].forEach((n, c) => { if (n && !P[l - 1].some(m => m && m.to.includes(c))) { const f = [0, 1, 2].filter(d => P[l - 1][d]).sort((a, b) => Math.abs(a - c) - Math.abs(b - c))[0]; P[l - 1][f].to.push(c); P[l - 1][f].to.sort(); } });
    if (!P.some((r, l) => l > 1 && l < 9 && r.some(n => n?.k === 'shop'))) { const l = 6 + Math.floor(rnd(S) * 2), c = [0, 1, 2].find(c => P[l][c]); P[l][c].k = 'shop'; }
    return P;
  }
  const nexts = S => (S.at === null ? S.map[0].map((n, c) => (n ? c : -1)).filter(c => c >= 0) : S.at[0] === LAYERS - 1 ? [9] : S.map[S.at[0]][S.at[1]].to);

  /* o: { hero, mt, lv, unl, trek, mod（今日の山の日づけの時だけ）, day } */
  function newRun(seed, o = {}) {
    const hero = o.hero || 0, h = H[hero], S = { v: VER, seed, r: seed | 0, u: 1, hero, mt: o.mt || 0, lv: o.lv || 0, unl: o.unl || 0, trek: o.trek ? 1 : 0, mod: o.mod || '', day: o.day || '', hp: h.hp, mx: h.hp, deck: [], rel: [h.rel], items: [], coin: 0, cut: 0, at: null, way: [], ph: 'map', b: null, rw: null, ev: null, sh: null, seen: [], got: [], met: [], st: { kill: 0, elite: 0, dmg: 0, froze: 0, turn: 0, max: 0, snow: 0, chain: 0 } };
    for (const id of h.deck) gain(S, { id }); if (S.lv >= 3) S.hp -= 6; if (S.lv >= 5) S.deck.push({ id: 'kajikami', u: S.u++ });
    if (S.mod === 'rich') S.coin = 200; if (S.mod === 'relic') { S.mx -= 12; S.hp = Math.min(S.hp, S.mx); S.rel.push(...offerRel(S, 2)); }
    S.map = makeMap(S); return S;
  }
  const has = (S, r) => S.rel.includes(r), LVL = (S, n) => S.lv >= n, slots = S => 3 + (has(S, 'bag') ? 2 : 0);
  function gain(S, c) { S.deck.push({ id: c.id, u: S.u++, ...(c.up ? { up: 1 } : {}) }); if (!S.got.includes(c.id)) S.got.push(c.id); }
  const pool = S => POOL.filter(k => !C[k].lk || C[k].lk <= S.unl);
  function offer(S, n, rare) {
    const L = []; while (L.length < n) { const x = rnd(S), r = rare ? (x < 0.45 ? 3 : 2) : x < 0.58 ? 1 : x < 0.91 ? 2 : 3, P = pool(S).filter(k => C[k].r === r && !L.some(o => o.id === k)), Q = P.length ? P : pool(S).filter(k => !L.some(o => o.id === k)); L.push({ id: pick(S, Q), ...(!rare && rnd(S) < 0.04 + 0.018 * (S.at ? S.at[0] : 0) ? { up: 1 } : {}) }); } return L;
  }
  const offerRel = (S, n) => shuf(S, Object.keys(R).filter(r => !R[r].h && !has(S, r))).slice(0, n), item = S => pick(S, Object.keys(I));
  const addItem = (S, i) => (S.items.length < slots(S) ? (S.items.push(i), true) : false);

  /* ---------- 戦い ---------- */
  const zone = T => (T <= -10 ? -3 : T <= -7 ? -2 : T <= -4 ? -1 : T >= 10 ? 3 : T >= 7 ? 2 : T >= 4 ? 1 : 0), calm = T => T >= -1 && T <= 1;
  const bonus = (t, T) => (t === 'i' ? 2 * Math.max(0, -zone(T)) : t === 'f' ? 2 * Math.max(0, zone(T)) : t === 'w' && calm(T) ? 2 : 0);
  const tempDmg = S => Math.max(0, [0, 0, 2, 5][Math.abs(zone(S.b.T))] - (has(S, 'coat') ? 2 : 0));
  function startFight(S, kinds, l, E) {
    const f = 1.15 * (1 + l * 0.033) * (1 + 0.1 * (LVL(S, 1) + LVL(S, 7))) * (S.trek ? 1 + S.mt * 0.22 : 1 + S.mt * 0.04) * (S.mod === 'glass' ? 0.7 : 1);
    let T = (has(S, 'tongs') ? 2 : 0) + (S.mod === 'storm' ? -5 : S.mod === 'heat' ? 5 : 0);
    S.b = {
      T, turn: 0, en: 3, enL: has(S, 'whistle') ? 1 : 0, blk: 0, later: has(S, 'rope') ? 6 : 0, thorn: 0, pow: 0, pw: {}, used: 0, last: '', cb: [], hits: 0, all: 0, mv: 0, slow: 0, hp0: S.hp, hand: [], disc: [], ex: [], draw: shuf(S, S.deck.map(c => ({ ...c }))),
      es: kinds.map((k, i) => { const h = K[k].hp, big = K[k].boss || k === 'giant' || k === 'boar' || k === 'mammoth' || k === 'lava', mx = Math.round(int(S, h[0], h[1]) * (K[k].boss ? f / (1 + l * 0.033) / (S.trek ? 1 : 1 + S.mt * 0.04) : kinds.length > 2 ? f * 0.8 : f)); return { k, hp: mx, mx, blk: 0, frost: 0, th: K[k].th, ice: 0, snow: 0, str: (big && LVL(S, 2) ? 1 : 0) + (LVL(S, 6) ? 1 : 0) + (S.mod === 'glass' ? 3 : 0) + (S.trek ? S.mt : 0) + (l >= 6 && !big && kinds.length === 1 ? 2 : 0), weak: 0, vuln: 0, st: 0, of: i * 2 + int(S, 0, 2), it: null }; }),
    };
    for (const k of kinds) if (!S.met.includes(k)) S.met.push(k);
    S.ph = 'battle'; E.push({ t: 'fight', boss: K[kinds[0]].boss ? 1 : 0, k: kinds[0] }); startTurn(S, E);
  }
  const live = B => B.es.filter(e => e.hp > 0);
  function drawN(S, n, E) {
    const B = S.b; for (let i = 0; i < n && B.hand.length < HAND; i++) { if (!B.draw.length) { if (!B.disc.length) break; B.draw = shuf(S, B.disc); B.disc = []; E.push({ t: 'shuffle' }); } const c = B.draw.pop(); B.hand.push(c); E.push({ t: 'draw', u: c.u }); }
  }
  function setT(S, d, E) {
    const B = S.b, o = B.T; B.T = Math.max(TMIN, Math.min(TMAX, B.T + d)); if (B.T === o) return; B.mv += Math.abs(B.T - o); E.push({ t: 'temp', from: o, to: B.T });
    if (has(S, 'stove') && ((o < 0 && B.T >= 0) || (o > 0 && B.T <= 0))) for (const e of live(B)) hurt(S, e, 4, E, 1);
  }
  function addBlk(S, n, E) { if (n > 0) { S.b.blk += n; E.push({ t: 'blk', n }); } }
  function addSnow(S, e, n, E) { if (e.hp <= 0 || n <= 0) return; e.snow += n; S.st.snow = Math.max(S.st.snow, e.snow); E.push({ t: 'snow', i: S.b.es.indexOf(e), n }); }
  function startTurn(S, E) {
    const B = S.b, keep = has(S, 'chalk') ? Math.floor(B.blk / 2) : 0; B.turn++; S.st.turn++; B.en = (S.mod === 'light' ? 4 : 3) + B.enL; B.enL = 0; B.used = 0; B.last = ''; B.cb = []; B.hits = 0; B.mv = 0; B.thorn = 0; B.blk = keep; addBlk(S, B.later, E); B.later = 0;
    if (B.turn > 1 && !has(S, 'thermo')) { const dr = M[S.mt].dr; setT(S, dr || (B.T < 0 ? 1 : B.T > 0 ? -1 : 0), E); B.mv = 0; } if (S.ph !== 'battle' || !live(B).length) return;
    for (const e of live(B)) { if (K[e.k].boss && !e.ph2 && e.hp <= e.mx * (LVL(S, 8) ? 0.65 : 0.5)) { e.ph2 = 1; e.st = 0; E.push({ t: 'phase', i: B.es.indexOf(e) }); } e.it = K[e.k].ai(e, B); }
    const sn = (B.pw.keep || 0) + (S.mod === 'deep' ? 1 : 0); if (sn) for (const e of live(B)) addSnow(S, e, sn, E);
    E.push({ t: 'turn', n: B.turn }); drawN(S, Math.max(1, (S.mod === 'light' ? 4 : 5) - B.slow + (B.turn === 1 && has(S, 'goggle') ? 2 : 0) + (has(S, 'feather') && calm(B.T) ? 1 : 0)), E); B.slow = 0;
  }
  const atkOf = (e, T = 0) => { if (!e.it || !e.it.a) return 0; const k = K[e.k], x = k.hot ? Math.floor(Math.max(0, T) / 2) : k.cold ? Math.floor(Math.max(0, -T) / 2) : 0; return Math.max(0, Math.floor((e.it.a + (e.it.x > 1 ? Math.ceil((e.str + x) / 2) : e.str + x)) * (e.weak ? 0.75 : 1))); };
  /* 敵へのダメージ。pierce 1＝守りを通りぬける（積雪など） */
  function hurt(S, e, n, E, pierce) {
    const B = S.b, i = B.es.indexOf(e); if (e.hp <= 0) return 0; let d = !pierce && e.vuln ? Math.floor(n * 1.5) : n; const all = d; if (!pierce) { const g = Math.min(e.blk, d); e.blk -= g; d -= g; if (g) E.push({ t: 'guard', i, n: g }); S.st.max = Math.max(S.st.max, all); }
    d = Math.min(d, 9999); const r = Math.min(e.hp, d); e.hp -= r; S.st.dmg += r; if (d || !n) E.push({ t: 'hit', i, n: d, snow: pierce ? 1 : 0, v: !pierce && e.vuln ? 1 : 0 }); if (!e.hp) { S.st.kill++; E.push({ t: 'die', i }); } return r;
  }
  function harm(S, n, E, how) {
    const B = S.b; let d = n; if (!how) { const g = Math.min(B.blk, d); B.blk -= g; d -= g; if (g) E.push({ t: 'pguard', n: g }); if (d && has(S, 'boots')) d--; }
    S.hp = Math.max(0, S.hp - d); if (d) E.push({ t: 'phit', n: d, how: how || '' }); if (!S.hp && has(S, 'charm')) { S.rel.splice(S.rel.indexOf('charm'), 1); S.hp = Math.min(10, S.mx); E.push({ t: 'charm', n: S.hp }); } return d;
  }
  function frost(S, e, n, E) {
    if (e.hp <= 0) return; const i = S.b.es.indexOf(e); n += has(S, 'kessho') ? 1 : 0; e.frost += n; E.push({ t: 'frost', i, n });
    if (!e.ice && e.frost >= e.th) { e.ice = 1; e.frost = 0; e.th += 3; S.st.froze++; E.push({ t: 'freeze', i }); if (has(S, 'bell')) { S.b.en++; E.push({ t: 'en', n: 1 }); } }
  }
  /* 数の計算（カードの文と、実際の効果の両方で使う） */
  const ATK = /^(dmg|crack|admg|chain|heat|steam|swing)$/;
  function val(S, d, op, n) {
    const B = S.b; if (!B) return n; const b = bonus(d.t, B.T);
    if (op === 'heat') n *= Math.max(0, B.T); else if (op === 'steam') n *= Math.max(0, -B.T); else if (op === 'swing') n *= B.mv; else if (op === 'chain') n *= B.used + 1; else if (op === 'blkcold') n *= Math.max(0, -B.T); else if (op === 'blksnow') n += live(B).reduce((a, e) => a + e.snow, 0);
    else if (/^(dmg|crack|admg|blk)$/.test(op)) n += b;
    if (ATK.test(op) && d.t !== 'z') n += B.pow + (d.t === 'f' && has(S, 'hiuchi') ? 3 : 0) + (d.c === 0 && has(S, 'knife') ? 3 : 0);
    if (/^a?snow$/.test(op) && has(S, 'sled')) n++;
    return n;
  }
  const canPlay = (S, c) => S.ph === 'battle' && card(c).r !== 9 && card(c).c <= S.b.en;
  /* 効果を順に働かせる（カードと持ちもので共用） */
  function run(S, d, e, i, E) {
    const B = S.b, hit = (q, n) => { B.hits++; const x = (B.all++ === 0 && has(S, 'pick') ? 8 : 0) + (B.hits % 3 === 0 && has(S, 'spike') ? 6 : 0); return hurt(S, q, n + x, E); };
    for (const [op, n0, m] of d.fx) {
      const n = val(S, d, op, n0), L = live(B);
      if (op === 'dmg') for (let k = 0; k < (m || 1); k++) hit(e, n);
      else if (op === 'crack') hit(e, n * (e.ice ? 2 : 1)); else if (/^(steam|chain|heat|swing)$/.test(op)) hit(e, n); else if (op === 'admg') for (const q of L) hit(q, n);
      else if (op === 'slide') { const s = e.snow; e.snow = 0; hit(e, s * n + B.pow); } else if (op === 'aslide') for (const q of L) { if (q.snow) hurt(S, q, q.snow * n, E, 1); }
      else if (op === 'blk' || op === 'blksnow' || op === 'blkcold') addBlk(S, n, E); else if (op === 'later') B.later += n; else if (op === 'thorn') B.thorn += n;
      else if (op === 'frost') frost(S, e, n, E); else if (op === 'afrost') for (const q of L) frost(S, q, n, E); else if (op === 'snow') addSnow(S, e, n, E); else if (op === 'asnow') for (const q of L) addSnow(S, q, n, E); else if (op === 'snowx') addSnow(S, e, e.snow * (n - 1), E);
      else if (op === 'melt') for (const q of L) q.snow = 0; else if (op === 'pw') { B.pw[m] = (B.pw[m] || 0) + n; E.push({ t: 'pw' }); } else if (op === 'pow') { B.pow += n; E.push({ t: 'pw' }); }
      else if (op === 'weak' || op === 'vuln') { if (e.hp > 0) { e[op] += n; E.push({ t: op, i, n }); } } else if (op === 'avuln') for (const q of L) { q.vuln += n; E.push({ t: 'vuln', i: B.es.indexOf(q), n }); } else if (op === 'aweak') for (const q of L) { q.weak += n; E.push({ t: 'weak', i: B.es.indexOf(q), n }); }
      else if (op === 'draw') drawN(S, n, E); else if (op === 'cdraw') { if (B.T <= -4) drawN(S, n, E); } else if (op === 'en') { B.en += n; E.push({ t: 'en', n }); } else if (op === 'enlater') B.enL += n;
      else if (op === 'heal') { const o = S.hp; S.hp = Math.min(S.mx, S.hp + n); E.push({ t: 'heal', n: S.hp - o }); } else if (op === 'calm') setT(S, -Math.sign(B.T) * Math.min(n, Math.abs(B.T)), E);
    }
    if (d.fx[0]?.[0] === 'steam') setT(S, -B.T, E); else if (d.d) setT(S, d.d, E);
  }
  /* いま種類 t のカードを使うと働くかけ合わせ（なければ ''） */
  const combo = (S, t) => { const k = S.b ? pairOf(S.b.last, t) : ''; return k && !S.b.cb.includes(k) ? k : ''; };
  function play(S, u, i, E) {
    const B = S.b, h = B.hand.findIndex(c => c.u === u), c = B.hand[h]; if (!c || !canPlay(S, c)) return null;
    const d = card(c); let e = null; if (d.g) { e = B.es[i]; if (!e || e.hp <= 0) return null; }
    B.en -= d.c; B.hand.splice(h, 1); E.push({ t: 'play', u, id: c.id, i: d.g ? i : -1 }); const ice = B.pw.ice || 0; run(S, d, e, i, E);
    const cb = combo(S, d.t); B.last = d.t; if (cb && live(B).length) { B.cb = [...B.cb, cb]; S.st.cb = Math.max(S.st.cb || 0, B.cb.length); E.push({ t: 'combo', k: cb }); run(S, { fx: CB[cb].fx, t: 'z', c: 1 }, null, -1, E); }
    B.used++; S.st.chain = Math.max(S.st.chain, B.used); if (d.t === 'i' && ice) addBlk(S, ice, E); if (d.t === 's' && has(S, 'shovel')) addBlk(S, 2, E); if (B.used === 4 && has(S, 'muffler')) addBlk(S, 6, E); if (B.pw.ride && B.used % 3 === 0) drawN(S, B.pw.ride, E);
    if (!d.p) (d.x ? B.ex : B.disc).push(c); if (!live(B).length) win(S, E); return E;
  }
  function useItem(S, k, E) { const id = S.items[k], d = I[id]; if (!d) return null; S.items.splice(k, 1); E.push({ t: 'item', id }); run(S, { ...d, t: 'z', c: 1 }, null, -1, E); if (!live(S.b).length) win(S, E); return E; }
  function endTurn(S, E) {
    const B = S.b; E.push({ t: 'end' }); if (has(S, 'lantern') && B.T >= 4) addBlk(S, 5, E); if (B.pw.oven && B.T >= 4) for (const e of live(B)) hurt(S, e, B.pw.oven, E, 1); if (!live(B).length) return win(S, E);
    const cd = tempDmg(S); if (cd) { harm(S, cd, E, B.T < 0 ? 'cold' : 'hot'); if (!S.hp) return lose(S, E); }
    B.disc.push(...B.hand.filter(c => c.id !== 'kajikami')); B.hand = [];
    for (const e of B.es) {
      if (e.hp <= 0) continue; const i = B.es.indexOf(e); e.blk = 0;
      if (e.snow) { hurt(S, e, e.snow, E, 1); if (B.pw.cold && e.hp > 0) frost(S, e, B.pw.cold, E); if (B.T >= 4) e.snow = Math.floor(e.snow / 2); else if (B.T > -4) e.snow = Math.max(0, e.snow - 2); if (e.hp <= 0) continue; }
      if (e.vuln) e.vuln--; if (e.ice) { e.ice = 0; E.push({ t: 'thaw', i }); continue; }
      const a = e.it, w = atkOf(e, B.T); E.push({ t: 'act', i, n: a.n, a: a.a ? 1 : 0 });
      if (a.a) for (let k = 0; k < (a.x || 1); k++) { harm(S, w, E); if (!S.hp) return lose(S, E); if (B.thorn) { hurt(S, e, B.thorn, E, 1); if (e.hp <= 0) break; } } if (e.hp <= 0) continue;
      if (a.b) { e.blk += a.b; E.push({ t: 'eblk', i, n: a.b }); } if (a.s) { e.str += a.s; E.push({ t: 'str', i, n: a.s }); } if (a.f && e.frost) { e.frost = 0; E.push({ t: 'clear', i }); } if (a.m && e.snow) { e.snow = Math.floor(e.snow / 2); E.push({ t: 'clear', i }); } if (a.w) { B.slow += a.w; E.push({ t: 'slow', i, n: a.w }); }
      if (a.c) setT(S, a.c, E); if (a.j) { for (let k = 0; k < a.j; k++) B.draw.splice(Math.floor(rnd(S) * (B.draw.length + 1)), 0, { id: 'kajikami', u: S.u++ }); E.push({ t: 'junk', i, n: a.j }); } if (e.weak) e.weak--; e.st++;
    }
    if (!live(B).length) return win(S, E); startTurn(S, E); if (!live(B).length) return win(S, E); return E;
  }
  function win(S, E) {
    const k = S.node, B = S.b, l = S.at[0]; if (B.T === -10) S.st.win10 = 1; if (B.T === 10) S.st.win10h = 1; if (k === 'boss' && S.hp >= B.hp0) S.st.clean = 1; S.b = null; if (has(S, 'yutanpo')) S.hp = Math.min(S.mx, S.hp + 5); E.push({ t: 'win' });
    if (k === 'elite') { S.st.elite++; if (has(S, 'diary')) { S.mx += 5; S.hp += 5; } }
    if (k === 'boss') {
      S.st.boss = (S.st.boss || 0) + 1; if (!S.trek || S.mt === M.length - 1) { S.ph = 'end'; S.res = 'win'; return E; }
      S.mt++; S.at = null; S.way = []; S.map = makeMap(S); S.hp = Math.min(S.mx, S.hp + Math.round(S.mx * 0.5)); S.ph = 'reward'; S.rw = { cards: offer(S, 3, true), rel: offerRel(S, 3), next: 1 }; return E;
    }
    const co = Math.round((k === 'elite' ? int(S, 28, 36) : int(S, 13, 19)) * (has(S, 'coin') ? 1.5 : 1)); S.coin += co; const it = rnd(S) < (k === 'elite' ? 0.5 : 0.3) ? item(S) : null, got = it && addItem(S, it) ? it : null;
    S.ph = 'reward'; S.rw = { cards: S.mod === 'rich' ? [] : offer(S, has(S, 'compass') ? 4 : 3), rel: k === 'elite' ? offerRel(S, 2) : [], co, it: got, l }; if (!S.rw.cards.length && !S.rw.rel.length) back(S); return E;
  }
  function lose(S, E) { S.ph = 'end'; S.res = 'lose'; S.by = live(S.b).map(e => e.k); E.push({ t: 'lose' }); return E; }

  /* ---------- 店 ---------- */
  function openShop(S) {
    const p = c => Math.round(({ 1: 40, 2: 60, 3: 90 }[C[c.id].r] + (c.up ? 20 : 0)) * (0.9 + rnd(S) * 0.2)); const L = offer(S, 4); L.push(...offer(S, 1, true).filter(c => !L.some(o => o.id === c.id)));
    S.sh = { cards: L.map(c => ({ ...c, p: p(c) })), rel: offerRel(S, 2).map(r => ({ r, p: int(S, 95, 115) })), items: shuf(S, Object.keys(I)).slice(0, 3).map(i => ({ i, p: int(S, 22, 30) })), cut: 45 + S.cut * 20 }; S.ph = 'shop';
  }

  /* ---------- 手 ---------- */
  function go(S, c, E) {
    const l = S.at === null ? 0 : S.at[0] + 1; if (!nexts(S).includes(c)) return null; S.at = [l, c]; S.way[l] = c === 9 ? 1 : c; const k = (S.node = l >= LAYERS ? 'boss' : S.map[l][c].k), mt = M[S.mt];
    if (k === 'fight') { let f, z = 0; const L = mt.foe(l); do f = pick(S, L); while (S.last === f.join() && ++z < 4); S.last = f.join(); startFight(S, f, l, E); }
    else if (k === 'elite') { const L = mt.el.filter(x => x !== S.lastE); S.lastE = pick(S, L); startFight(S, [S.lastE], l - 3, E); } else if (k === 'boss') startFight(S, [mt.boss], l, E);
    else if (k === 'rest') S.ph = 'rest'; else if (k === 'shop') openShop(S); else if (k === 'relic') { S.ph = 'reward'; S.rw = { cards: [], rel: offerRel(S, 3), l }; }
    else { const A = Object.keys(EV), L = A.filter(e => !S.seen.includes(e)); S.ev = pick(S, L.length ? L : A); S.seen.push(S.ev); S.ph = 'event'; }
    return E;
  }
  const back = S => { S.ph = 'map'; S.rw = null; S.ev = null; S.ch = null; S.sh = null; }, heal = (S, n) => (S.hp = Math.max(1, Math.min(S.mx, S.hp + n))), restN = S => Math.round(S.mx * (LVL(S, 4) ? 0.22 : 0.3)) + (has(S, 'flask') ? 8 : 0);
  const chOK = (S, c) => (S.ch === 'up' ? !c.up && c.id !== 'kajikami' : true), swap = (S, c) => { const n = offer(S, 1)[0]; c.id = n.id; c.up = 1; if (!S.got.includes(n.id)) S.got.push(n.id); return n.id; };
  function act(S, a) {
    const E = [];
    if (S.ph === 'map') return a.k === 'go' ? go(S, a.c, E) : null;
    if (S.ph === 'battle') return a.k === 'play' ? play(S, a.u, a.i, E) : a.k === 'item' ? useItem(S, a.i, E) : a.k === 'end' ? endTurn(S, E) : null;
    if (S.ph === 'reward') {
      const w = S.rw; if (a.k === 'card' && !w.rel.length && w.cards[a.i]) { gain(S, w.cards[a.i]); w.cards = []; } else if (a.k === 'rel' && w.rel.includes(a.r)) { S.rel.push(a.r); w.rel = []; } else if (a.k === 'skip') { if (w.rel.length) w.rel = []; else { w.cards = []; S.coin += 12; } } else return null; if (!w.cards.length && !w.rel.length) back(S); return E;
    }
    if (S.ph === 'rest') { if (a.k === 'heal') { heal(S, restN(S)); back(S); } else if (a.k === 'up' && S.deck.some(c => !c.up && c.id !== 'kajikami')) { S.ph = 'choose'; S.ch = 'up'; S.bk = 'rest'; } else return null; return E; }
    if (S.ph === 'shop') {
      const s = S.sh; if (a.k === 'leave') { back(S); return E; } if (a.k === 'cutb') { if (S.coin < s.cut || s.done) return null; S.ph = 'choose'; S.ch = 'cut'; S.bk = 'shop'; return E; }
      const L = { card: s.cards, rel: s.rel, item: s.items }[a.k], o = L && L[a.i]; if (!o || o.sold || S.coin < o.p) return null; if (a.k === 'item' && !addItem(S, o.i)) return null; if (a.k === 'card') gain(S, o); if (a.k === 'rel') S.rel.push(o.r); S.coin -= o.p; o.sold = 1; return E;
    }
    if (S.ph === 'event') {
      const o = EV[S.ev].op[a.i]; if (a.k !== 'opt' || !o || (o.need && S.coin < o.need)) return null; if (o.mx) { S.mx += o.mx; S.hp = Math.min(S.hp + Math.max(0, o.mx), S.mx); } if (o.hp) heal(S, o.hp); if (o.co) S.coin += o.co; if (o.junk) S.deck.push({ id: 'kajikami', u: S.u++ });
      if (o.it) for (let k = 0; k < o.it; k++) { const i = item(S); if (addItem(S, i)) E.push({ t: 'gotitem', id: i }); }
      if (/^(relic|rare|card)$/.test(o.k)) { const rel = o.k === 'relic' ? offerRel(S, 1) : []; S.ev = null; S.ph = 'reward'; S.rw = { cards: o.k === 'relic' ? [] : offer(S, 3, o.k === 'rare'), rel }; if (!S.rw.cards.length && !rel.length) back(S); }
      else if (o.k === 'up2') { shuf(S, S.deck.filter(c => !c.up && c.id !== 'kajikami')).slice(0, 2).forEach(c => { c.up = 1; E.push({ t: 'upd', id: c.id }); }); back(S); } else if (o.k) { S.ph = 'choose'; S.ch = o.k; S.bk = 'event'; S.paid = 1; } else back(S); return E;
    }
    if (S.ph === 'choose') {
      if (a.k === 'cancel') { const p = S.paid; S.paid = 0; S.ch = null; if (p) back(S); else S.ph = S.bk; return E; } const c = S.deck.find(c => c.u === a.u); if (a.k !== 'pick' || !c || !chOK(S, c)) return null; S.paid = 0;
      if (S.ch === 'up') c.up = 1; else if (S.ch === 'cut') { S.deck.splice(S.deck.indexOf(c), 1); if (S.bk === 'shop') { S.coin -= S.sh.cut; S.cut++; S.sh.done = 1; S.ph = 'shop'; S.ch = null; return E; } } else E.push({ t: 'swap', id: swap(S, c) }); back(S); return E;
    }
    return null;
  }
  /* 点数：高さ・たおした敵・主・残った体力。きびしさで増える */
  const score = S => { const l = S.at ? S.at[0] + 1 : 0, w = S.res === 'win'; return Math.round((((S.trek ? S.mt : 0) * 11 + l) * 30 + S.st.kill * 8 + S.st.elite * 40 + (S.st.boss || 0) * 300 + (w ? 200 + S.hp * 4 + Math.max(0, 150 - S.st.turn) * 2 : 0)) * (1 + S.lv * 0.12) * (1 + (S.trek ? 0 : S.mt * 0.15))); };

  /* ---------- 文 ---------- */
  const PWT = { ice: n => `氷のカードを使うたび、守り${n}`, keep: n => `番のはじめ、敵ぜんぶに積雪${n}`, cold: n => `積雪でダメージをあたえるたび、霜${n}`, ride: n => `カードを3枚使うたび、${n}枚引く`, oven: n => `4度以上で番を終えると、敵ぜんぶに${n}ダメージ` };
  const TX = {
    dmg: (n, m) => `${n}ダメージ${m > 1 ? `を${m}回` : ''}`, admg: n => `敵ぜんぶに${n}ダメージ`, crack: n => `${n}ダメージ。こおっている敵には2倍`, steam: (n, m, r) => `寒さ1度につき${r}ダメージ（${n}）。0度にもどる`, heat: (n, m, r) => `暑さ1度につき${r}ダメージ（${n}）`, swing: (n, m, r) => `この番に動いた温度1度につき${r}ダメージ（${n}）`, chain: (n, m, r) => `この番に使った枚数×${r}ダメージ（${n}）`, slide: n => `積雪をぜんぶ消して、その${n}倍のダメージ`, aslide: () => '敵ぜんぶに、積雪と同じダメージ。積雪はへらない',
    blk: n => `守り${n}`, blksnow: (n, m, r) => `守り${r}＋敵の積雪の合計（${n}）`, blkcold: (n, m, r) => `寒さ1度につき守り${r}（${n}）`, later: n => `次の番のはじめにも守り${n}`, thorn: n => `次の敵の番、攻撃されるたびに${n}ダメージを返す`, frost: n => `霜${n}`, afrost: n => `敵ぜんぶに霜${n}`, snow: n => `積雪${n}`, asnow: n => `敵ぜんぶに積雪${n}`, snowx: () => '敵の積雪が2倍になる', melt: () => '敵の積雪が消える', pw: (n, m) => PWT[m](n), pow: n => `この戦いの間、攻撃のダメージ+${n}`,
    weak: n => `弱気${n}`, vuln: n => `ひるみ${n}`, aweak: n => `敵ぜんぶに弱気${n}`, draw: n => `${n}枚引く`, cdraw: n => `-4度以下なら${n}枚引く`, en: n => `気力+${n}`, enlater: n => `次の番、気力+${n}`, heal: n => `体力が${n}回復`, calm: n => (n > 9 ? '0度にもどる' : `0度に${n}近づく`),
  };
  /* カードの文：[文, いつもより数がふえているか] の一覧 */
  function text(S, c) {
    const d = card(c); if (d.r === 9) return [['使えない。番の終わりに消える', false]];
    const L = d.fx.map(([op, n, m]) => { const v = S ? val(S, d, op, n) : n, sp = /^(steam|chain|blksnow|blkcold|heat|swing)$/.test(op); return [S && S.b ? TX[op](v, m, n) : sp ? TX[op]('', m, n).replace('（）', '') : TX[op](n, m, n), !sp && v > n && op !== 'calm']; }); if (d.p) L.push(['ずっと働く', false]); else if (d.x) L.push(['1つの戦いで1回だけ', false]); return L;
  }
  const clone = S => { const b = S.b; return { ...S, rel: S.rel.slice(), items: S.items.slice(), st: { ...S.st }, b: b && { ...b, pw: { ...b.pw }, hand: b.hand.slice(), disc: b.disc.slice(), ex: b.ex.slice(), draw: b.draw.slice(), es: b.es.map(e => ({ ...e })) } }; };
  const incoming = S => S.b.es.reduce((a, e) => a + (e.hp > 0 && !e.ice && e.it?.a ? Math.max(0, atkOf(e, S.b.T) - (has(S, 'boots') ? 1 : 0)) * (e.it.x || 1) : 0), 0);
  const okRun = S => !!S && S.v === VER && Array.isArray(S.deck) && S.deck.every(c => C[c.id]) && Array.isArray(S.rel) && S.rel.every(r => R[r]) && Array.isArray(S.items) && S.items.every(i => I[i]) && (!S.b || S.b.es.every(e => K[e.k])) && Array.isArray(S.map) && !!M[S.mt] && !!H[S.hero] && Number.isFinite(S.hp);
  return { TMIN, TMAX, LAYERS, POOL, LOCKED, card, newRun, nexts, act, zone, calm, bonus, tempDmg, val, text, clone, incoming, atkOf, canPlay, chOK, okRun, slots, restN, score, PWT, combo };
})();
