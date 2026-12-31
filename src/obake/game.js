/* おばけ横丁 — game.js：店の動き（画面のことは書かない。画面なしでも動く。画面は app.js）
 * 長さの単位は「歩幅」。x は右、y は手前。店の床は ROOM の中
 * S … そのまま端末に残せる形（数だけ）。起きたことは S.ev に足す（画面が読んで、飛ぶ物・音を出す） */
const Ob = (() => {
  const ROOM = { x0: 3.5, x1: 13.6, y0: 2.7, y1: 12.9 }, PILE = { x: 3.7, y: 7.4 }, COUNTER = [{ x: 6.2, y: 12.7 }, { x: 11.2, y: 12.7 }], CASH = [{ x: 4.4, y: 12.2 }, { x: 9.3, y: 12.2 }];
  const POTX = [5.7, 8.7, 11.7], potIn = k => ({ x: POTX[k] - 0.75, y: 5.3 }), potOut = k => ({ x: POTX[k] + 0.75, y: 5.3 });
  /* 町ごとの店。price … 1つの値段、cost … 広げる値段にかける数 */
  const TOWN = [
    { name: '一丁目', shop: 'おでん屋', raw: 'だいこん', dish: 'おでん', price: 4, cost: 1 },
    { name: '二丁目', shop: 'たこ焼き屋', raw: 'たこの足', dish: 'たこ焼き', price: 7, cost: 2.2 },
    { name: '三丁目', shop: 'かき氷屋', raw: '氷', dish: 'かき氷', price: 12, cost: 4.2 },
  ];
  /* 店を広げる順番。同時に出るのは3つまで。slot … 出る場所（鍋は置く場所に出る） */
  const UP = [
    { id: 'pot2', n: '鍋をふやす', c: 60, at: { x: POTX[1], y: 4.6 } }, { id: 'cap1', n: 'たくさん持てる', c: 90, slot: 0 }, { id: 'saw1', n: 'のこぎり強化', c: 130, slot: 1 },
    { id: 'pot3', n: '鍋をふやす', c: 190, at: { x: POTX[2], y: 4.6 } }, { id: 'foot', n: '足が速くなる', c: 210, slot: 2 }, { id: 'feed', n: '鍋まで自動で運ぶ', c: 340, slot: 0 },
    { id: 'win2', n: '窓口をふやす', c: 420, slot: 1 }, { id: 'help', n: 'お手伝いを呼ぶ', c: 560, slot: 2 }, { id: 'saw2', n: 'のこぎり強化', c: 680, slot: 0 }, { id: 'cap2', n: 'もっと持てる', c: 800, slot: 1 },
    { id: 'taste', n: '味がよくなる', c: 1120, slot: 2 }, { id: 'line', n: '窓口まで自動で運ぶ', c: 1600, slot: 0 }, { id: 'next', n: '次の町へ', c: 2880, slot: 1, last: 1 },
  ];
  const SLOT = [{ x: 5.6, y: 8.9 }, { x: 8.7, y: 8.9 }, { x: 11.8, y: 8.9 }], padAt = u => u.at || SLOT[u.slot];
  const has = (S, id) => S.up.includes(id), near = (a, b, r) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < r * r;
  const fresh = (town = 0, lap = 1, keep = {}) => ({ v: 1, town, lap, t: 0, x: 5.6, y: 10.9, face: -1, walk: 0, carry: '', n: 0, cash: 0, raw: 24, cut: 0, pots: [{ in: 0, out: 0, p: 0 }], bar: [0, 0], bills: [0, 0], q: [0, 0], cd: 0, up: [], paid: {}, helper: null, served: keep.served || 0, best: keep.best || 0, ev: [] });
  const cap = S => (has(S, 'cap2') ? 60 : has(S, 'cap1') ? 30 : 14), sawLv = S => (has(S, 'saw1') ? 1 : 0) + (has(S, 'saw2') ? 1 : 0), cutRate = S => [2.6, 5.2, 9.5][sawLv(S)];
  const price = S => Math.round(TOWN[S.town].price * (has(S, 'taste') ? 1.75 : 1) * (1 + (S.lap - 1) * 0.5)), cost = (S, u) => Math.round((u.c * TOWN[S.town].cost * (1 + (S.lap - 1) * 0.6)) / 10) * 10;
  /* いま出ている「広げる」印 */
  const pads = S => UP.filter(u => !has(S, u.id)).slice(0, 3).filter(u => !u.last || S.up.length === UP.length - 1);
  const PILE_MAX = 260, IN_MAX = 24, OUT_MAX = 60;

  function step(S, dt, mv) {
    S.t += dt; const ev = (k, a, b, n = 1) => S.ev.length < 200 && S.ev.push({ k, a, b, n });
    /* 歩く */
    const l = Math.hypot(mv.x, mv.y);
    if (l > 0.08) { const v = (has(S, 'foot') ? 6 : 4.4) * Math.min(1, l) * dt; S.x = Math.min(ROOM.x1, Math.max(ROOM.x0, S.x + (mv.x / l) * v)); S.y = Math.min(ROOM.y1, Math.max(ROOM.y0 + 2.2, S.y + (mv.y / l) * v)); if (Math.abs(mv.x) > 0.1) S.face = Math.sign(mv.x); S.walk += v; }
    /* 切る */
    if (S.raw < PILE_MAX) { S.cut += cutRate(S) * dt; while (S.cut >= 1) { S.cut--; S.raw++; ev('cut'); } }
    /* 自動で鍋へ */
    if (has(S, 'feed')) { S.fd = (S.fd || 0) + dt * 5; while (S.fd >= 1) { S.fd--; const p = S.pots.filter(p => p.in < IN_MAX).sort((a, b) => a.in - b.in)[0]; if (p && S.raw > 0) { S.raw--; p.in++; } } }
    /* 料理 */
    S.pots.forEach((p, k) => { if (p.in > 0 && p.out < OUT_MAX) { p.p += dt * 1.7; if (p.p >= 1) { p.p -= 1; p.in--; p.out++; ev('cook', k); } } });
    /* 自動で窓口へ */
    const wins = has(S, 'win2') ? 2 : 1;
    if (has(S, 'line')) { S.ln = (S.ln || 0) + dt * 6; while (S.ln >= 1) { S.ln--; const p = S.pots.reduce((a, b) => (b.out > a.out ? b : a)), w = wins > 1 && S.bar[1] < S.bar[0] ? 1 : 0; if (p.out > 0 && S.bar[w] < 40) { p.out--; S.bar[w]++; } } }
    /* 窓口：おばけに出して、葉っぱをもらう */
    for (let w = 0; w < wins; w++) { S.q[w] += dt * 3.2; if (S.q[w] > 1) { if (S.bar[w] > 0) { S.q[w] -= 1; S.bar[w]--; S.bills[w] += price(S); S.served++; ev('serve', w); } else S.q[w] = 1; } }
    /* 持つ・置く・拾う（1つずつ、短い間をあけて） */
    S.cd -= dt;
    if (S.cd <= 0) {
      const C = cap(S), fast = Math.max(1, Math.round(C / 26)); let hit = false;
      const take = (kind, src, at, get) => { if (hit || (S.carry && S.carry !== kind) || S.n >= C) return; const n = Math.min(fast, C - S.n, get()); if (n > 0) { src(n); S.carry = kind; S.n += n; hit = true; ev('take', at, kind, n); } };
      const drop = (kind, put, at) => { if (hit || S.carry !== kind || S.n <= 0) return; const n = Math.min(fast, S.n); put(n); S.n -= n; if (!S.n) S.carry = ''; hit = true; ev('drop', at, kind, n); };
      S.pots.forEach((p, k) => { if (near(S, potIn(k), 1) || near(S, potOut(k), 1)) drop('raw', n => (p.in += n), potIn(k)); }); /* できた料理の前でも、材料は鍋に入る（手がふさがって困らないように） */ for (let w = 0; w < wins; w++) if (near(S, COUNTER[w], 1.7)) drop('dish', n => (S.bar[w] += n), COUNTER[w]);
      if (near(S, PILE, 1.35)) take('raw', n => (S.raw -= n), PILE, () => S.raw); S.pots.forEach((p, k) => { if (near(S, potOut(k), 1)) take('dish', n => (p.out -= n), potOut(k), () => p.out); });
      if (hit) S.cd = 0.05;
    }
    for (let w = 0; w < 2; w++) if (S.bills[w] > 0 && near(S, CASH[w], 1.9)) { const n = S.bills[w]; S.bills[w] = 0; S.cash += n; ev('cash', CASH[w], n, Math.min(24, Math.ceil(n / price(S)))); }
    /* 印の上に立つと、葉っぱを払う */
    for (const u of pads(S)) {
      if (S.cash <= 0 || !near(S, padAt(u), 0.95)) continue; const c = cost(S, u), done = S.paid[u.id] || 0, n = Math.min(S.cash, c - done, Math.max(1, Math.ceil((c / 1.3) * dt))); S.cash -= n; S.paid[u.id] = done + n; ev('pay', padAt(u));
      if (S.paid[u.id] >= c) { S.up.push(u.id); delete S.paid[u.id]; if (u.id === 'pot2' || u.id === 'pot3') S.pots.push({ in: 0, out: 0, p: 0 }); if (u.id === 'help') S.helper = { x: 8.7, y: 10, n: 0, k: 0, go: 'out' }; ev('up', padAt(u), u.id); }
      break;
    }
    /* お手伝い：いちばんたまっている鍋から、空いている窓口へ */
    const H = S.helper;
    if (H) {
      const w = wins > 1 && S.bar[1] < S.bar[0] ? 1 : 0; if (H.go === 'out' && !H.n) H.k = S.pots.reduce((b, p, k) => (p.out > S.pots[b].out ? k : b), 0);
      const g = H.go === 'out' ? { x: potOut(H.k).x, y: potOut(H.k).y + 0.7 } : { x: COUNTER[H.w].x + 0.6, y: COUNTER[H.w].y - 1 }, dx = g.x - H.x, dy = g.y - H.y, d = Math.hypot(dx, dy), v = 3.6 * dt;
      if (d > 0.25) { H.x += (dx / d) * Math.min(v, d); H.y += (dy / d) * Math.min(v, d); H.walk = (H.walk || 0) + v; if (Math.abs(dx) > 0.2) H.face = Math.sign(dx); }
      else { H.cd = (H.cd || 0) - dt; if (H.cd <= 0) { H.cd = 0.09; if (H.go === 'out') { const p = S.pots[H.k]; if (p.out > 0 && H.n < 12) { p.out--; H.n++; } else if (H.n) { H.go = 'bar'; H.w = w; } } else if (H.n) { H.n--; S.bar[H.w]++; } else H.go = 'out'; } }
    }
  }
  /* はじめての人への矢印：次に行く所 */
  function hint(S) {
    if (S.up.length >= 3) return null; const P = pads(S), u = P.find(u => S.cash >= cost(S, u) - (S.paid[u.id] || 0)); if (u) return padAt(u); if (S.bills[0] >= 24) return CASH[0];
    if (S.carry === 'raw') { const k = S.pots.reduce((b, p, k) => (p.in < S.pots[b].in ? k : b), 0); return S.n >= cap(S) * 0.7 || S.raw < 2 ? potIn(k) : near(S, PILE, 1.8) ? null : potIn(k); }
    if (S.carry === 'dish') return COUNTER[0]; const k = S.pots.findIndex(p => p.out >= 6); return k >= 0 ? potOut(k) : S.pots.some(p => p.in > 3) ? (S.bills[0] ? CASH[0] : null) : PILE;
  }
  const next = S => fresh((S.town + 1) % TOWN.length, S.lap + (S.town + 1 >= TOWN.length ? 1 : 0), S);
  const ok = S => !!S && S.v === 1 && Number.isInteger(S.town) && !!TOWN[S.town] && Number.isInteger(S.lap) && S.lap > 0 && S.lap < 1000 && [S.x, S.y, S.n, S.cash, S.raw, S.cut, S.served, S.t].every(Number.isFinite) && Array.isArray(S.pots) && S.pots.length > 0 && S.pots.length < 4 && S.pots.every(p => p && [p.in, p.out, p.p].every(Number.isFinite)) && ['bar', 'bills', 'q'].every(k => Array.isArray(S[k]) && S[k].length === 2 && S[k].every(Number.isFinite)) && Array.isArray(S.up) && S.up.every(i => UP.some(u => u.id === i)) && !!S.paid && typeof S.paid === 'object' && ['', 'raw', 'dish'].includes(S.carry);
  return { ROOM, PILE, COUNTER, CASH, POTX, potIn, potOut, TOWN, UP, padAt, pads, cost, price, cap, has, sawLv, cutRate, fresh, step, hint, next, ok, near, PILE_MAX };
})();
if (typeof module === 'object') module.exports = Ob;
