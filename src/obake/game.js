/* おばけ横丁 — game.js：店の動き（画面のことは書かない。画面なしでも動く。画面は app.js）
 * 長さの単位は「歩幅」。x は右、y は手前。店の床は ROOM の中
 * 町ごとに、材料の集め方がちがう：0 のこぎりで切った山から運ぶ／1 海から出る大ダコの足を斬る（最後はボス）／2 雪玉を転がして大きくし、機械へ入れる（S.f … 町の外の様子。残さない）
 * S … そのまま端末に残せる形（数だけ）。起きたことは S.ev に足す（画面が読んで、飛ぶ物・音を出す） */
const Ob = (() => {
  const ROOM = { x0: 3.5, x1: 13.6, y0: 2.7, y1: 12.9 }, PILE = { x: 3.7, y: 7.4 }, COUNTER = [{ x: 6.2, y: 12.7 }, { x: 11.2, y: 12.7 }], CASH = [{ x: 6.2, y: 11.7 }, { x: 11.2, y: 11.7 }];
  const POTX = [5.7, 8.7, 11.7], potIn = k => ({ x: POTX[k] - 0.75, y: 5.3 }), potOut = k => ({ x: POTX[k] + 0.75, y: 5.3 });
  /* 町ごとの店。price … 1つの値段、cost … 広げる値段にかける数 */
  const TOWN = [
    { name: '一丁目', shop: 'おでん屋', raw: 'だいこん', dish: 'おでん', price: 4, cost: 1 },
    { name: '二丁目', shop: 'たこ焼き屋', raw: 'たこの足', dish: 'たこ焼き', price: 7, cost: 1.9 },
    { name: '三丁目', shop: 'かき氷屋', raw: '氷', dish: 'かき氷', price: 12, cost: 3.4 },
  ];
  /* 町の外（店の左）。gate … 店とつながっている所の y */
  const FIELD = [null, { x0: -4.8, x1: 3.3, y0: 4.7, y1: 11.3, gate: [5.3, 10.3] }, { x0: -9.6, x1: 3.2, y0: 4.3, y1: 13, gate: [5.3, 7.3] }];
  const SPOT = [[-3.5, 6], [-1, 5.9], [1.5, 6.4], [-3.2, 9.9], [-0.6, 9.6], [1.8, 9.7]], BOSS = { x: -6.3, y: 8 }, HOP = { x: 3.1, y: 9.4 }, CELL = 0.5, GW = 26, GH = 18;
  const NAME = [{}, { saw: '包丁', feed: '切り身が鉄板へ飛ぶ', pot: '鉄板をふやす', next: '大ダコにいどむ' }, { saw: '雪玉の大きさ', feed: '雪がすぐ積もる', pot: '機械をふやす', fire: 'けずる速さ' }];
  const nameOf = (S, u) => NAME[S.town][u.id] || NAME[S.town][u.k] || u.n;
  /* 店を広げる順番。同時に出るのは3つまで。出る場所は、空いている所を pads が決める（鍋は置く場所に出る）
   * k … 同じ物のLV（LV2、LV3…と上がる）。値段は「上手な人で、次のLVUPまで8〜20秒」になるように、自動で遊ばせて決めた */
  const UP = [
    { id: 'cap1', k: 'cap', n: '持てる数', c: 40 }, { id: 'pot2', k: 'pot', n: '鍋をふやす', c: 60, at: { x: POTX[1], y: 4.6 } }, { id: 'saw1', k: 'saw', n: 'のこぎり', c: 90 }, { id: 'fire1', k: 'fire', n: '火力', c: 120 }, { id: 'taste', k: 'taste', n: '味', c: 160 },
    { id: 'cap2', k: 'cap', n: '持てる数', c: 300 }, { id: 'foot', n: '足が速くなる', c: 400 }, { id: 'win2', n: '窓口をふやす', c: 500 }, { id: 'feed', n: '鍋まで自動', c: 700 }, { id: 'saw2', k: 'saw', n: 'のこぎり', c: 900 }, { id: 'fire2', k: 'fire', n: '火力', c: 1100 },
    { id: 'pot3', k: 'pot', n: '鍋をふやす', c: 1400, at: { x: POTX[2], y: 4.6 } }, { id: 'cap3', k: 'cap', n: '持てる数', c: 1800 }, { id: 'fence', n: '柵をじょうぶに', c: 2000 }, { id: 'taste2', k: 'taste', n: '味', c: 2600 }, { id: 'help', n: 'お手伝いを呼ぶ', c: 3600 },
    { id: 'saw3', k: 'saw', n: 'のこぎり', c: 4600 }, { id: 'fire3', k: 'fire', n: '火力', c: 6000 }, { id: 'line', n: '窓口まで自動', c: 8000 }, { id: 'cap4', k: 'cap', n: '持てる数', c: 10000 }, { id: 'next', n: '次の町へ', c: 16000, last: 1 },
  ];
  const SLOT = [{ x: 5.6, y: 8.9 }, { x: 8.7, y: 8.9 }, { x: 11.8, y: 8.9 }], padAt = u => u.at;
  const has = (S, id) => S.up.includes(id), near = (a, b, r) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < r * r;
  const fresh = (town = 0, lap = 1, keep = {}) => ({ v: 1, town, lap, t: 0, x: 5.6, y: 10.9, face: -1, walk: 0, carry: '', n: 0, cash: 0, raw: 40, cut: 0, pots: [{ in: 0, out: 0, p: 0 }], bar: [0, 0], bills: [0, 0], q: [0, 0], cd: 0, up: [], paid: {}, sl: {}, push: 0, ease: 0, ck: null, helper: null, served: keep.served || 0, best: keep.best || 0, ev: [] });
  /* LV。CAP 持てる数／SAW 1秒に切る枚数／FIRE 鍋1つが1秒に作る数／TASTE 値段の倍率 */
  const LV = { cap: [16, 34, 70, 130, 220], saw: [7, 16, 38, 90], fire: [5, 11, 26, 60], taste: [1, 2, 4] }, lv = (S, k) => S.up.filter(i => UP.some(u => u.id === i && u.k === k)).length, val = (S, k) => LV[k][Math.min(LV[k].length - 1, lv(S, k))];
  const cap = S => val(S, 'cap'), sawLv = S => lv(S, 'saw'), cutRate = S => val(S, 'saw');
  const price = S => Math.round(TOWN[S.town].price * val(S, 'taste') * (1 + (S.lap - 1) * 0.5)), cost = (S, u) => { const c = u.c * TOWN[S.town].cost * (1 + (S.lap - 1) * 0.6), q = 10 ** Math.max(1, Math.floor(Math.log10(c)) - 1); return Math.round(c / q) * q; };
  /* いま出ている「広げる」印 */
  function pads(S) {
    const L = UP.filter(u => !has(S, u.id)).slice(0, 3).filter(u => !u.last || S.up.length === UP.length - 1), ids = L.map(u => u.id); for (const k in S.sl) if (!ids.includes(k)) delete S.sl[k];
    return L.map(u => { if (u.at) return { ...u, n: nameOf(S, u) }; let n = S.sl[u.id]; if (!SLOT[n]) { const use = Object.values(S.sl); n = S.sl[u.id] = [0, 1, 2].find(k => !use.includes(k)) ?? 0; } return { ...u, n: nameOf(S, u), at: SLOT[n] }; });
  }
  /* 柵：待たせるほど、おばけに押されて曲がる（push 0〜1。1でこわれる）。放っておくと rush 秒でこわれる（時間がたつほど短い）。持てるだけ1回運ぶと、だいたいまっすぐに戻る
   * ease … こわれた回数。やり直すたびに、すこしだけ勢いが弱まる */
  const rush = S => Math.max(12, 29 - (S.t / 60) * 3.3) * (has(S, 'fence') ? 1.45 : 1) * 1.15 ** Math.min(6, S.ease) * (S.town === 2 ? 1.75 : S.town || S.lap > 1 ? 1 : 1.15), hold = S => cap(S) * 1.15, GRACE = 12;
  const bow = (S, x) => 2 * Math.pow(Math.min(1, S.push), 0.8) * Math.sin(Math.PI * Math.min(1, Math.max(0, (x - 3.4) / 10.9)));
  /* やり直す所：最後に広げた時の店（なければ、この町のはじめ） */
  const retry = S => { const c = S.ck ? JSON.parse(JSON.stringify(S.ck)) : fresh(S.town, S.lap, S); return { ...c, push: 0, ease: S.ease + 1, ck: S.ck, f: null, ev: [] }; };
  const PILE_MAX = 260, RAW_MAX = 900, IN_MAX = 160, OUT_MAX = 500;

  /* calm … 柵が押されない（題の画面の、うしろで動いている店） */
  /* 町の外の様子を、はじめの形で作る */
  function field(S) {
    if (S.town === 1) return { tk: SPOT.map((_, i) => ({ i, hp: 0, max: 1, t: 0, wait: i * 0.35, cd: 1.5 })), loose: SPOT.map(() => 0), at: 0, tel: [], boss: null, stun: 0, kx: 0, ky: 0 };
    if (S.town === 2) return { snow: new Float32Array(GW * GH).fill(1), ball: { x: -1.5, y: 8.4, m: 0, vx: 0, vy: 0, roll: 0, dir: 0, wait: 0 }, men: Array.from({ length: 4 }, (_, i) => ({ x: -7.5 + i * 2.2, y: i % 2 ? 6 : 11, wait: 0, d: i })) };
    return null;
  }
  const DMG = [5, 13, 32, 80], REACH = [2, 2.3, 2.6, 3], dmg = S => DMG[sawLv(S)], reach = S => REACH[sawLv(S)];
  const BALL = [36, 100, 270, 700], GAIN = [0.9, 1.9, 3.6, 7], ballMax = S => BALL[sawLv(S)], ballR = m => 0.45 + (Math.max(0, m) / 700) ** 0.46 * 1.9;
  /* 店と町の外を、入口からだけ行き来できる */
  function walk(S, nx, ny) {
    const F = FIELD[S.town]; if (!F) { S.x = Math.min(ROOM.x1, Math.max(ROOM.x0, nx)); S.y = Math.max(ROOM.y0 + 2.2, ny); return; }
    const out = S.x < F.x1 + 0.1, inGate = S.y >= F.gate[0] && S.y <= F.gate[1]; if (out) { const go = nx > F.x1 && inGate; S.x = Math.min(go ? ROOM.x1 : F.x1, Math.max(F.x0, nx)); S.y = Math.min(F.y1, Math.max(F.y0, ny)); } else { S.x = Math.min(ROOM.x1, Math.max(inGate ? F.x0 : ROOM.x0, nx)); S.y = Math.max(ROOM.y0 + 2.2, ny); }
    if (Math.abs(S.x - F.x1) < 0.35) S.y = Math.min(F.gate[1], Math.max(F.gate[0], S.y));
  }
  /* 二丁目：大ダコの足。近づくと自動で斬る。斬った分だけ切り身がちらばる。足は、赤い丸の所へたたきつけてくる */
  function tako(S, dt, ev) {
    const F = S.f, B = F.boss, D = dmg(S), n = Math.min(6, 3 + sawLv(S)); F.stun = Math.max(0, F.stun - dt); if (F.kx || F.ky) { walk(S, S.x + F.kx * dt, S.y + F.ky * dt); F.kx *= 1 - Math.min(1, dt * 7); F.ky *= 1 - Math.min(1, dt * 7); if (Math.hypot(F.kx, F.ky) < 0.3) F.kx = F.ky = 0; }
    let up = 0; for (const k of F.tk) if (k.hp > 0) { up++; k.t += dt; }
    for (const k of F.tk) if (k.hp <= 0) { k.t = 0; if ((k.wait -= dt) <= 0 && up < n && !near(S, { x: SPOT[k.i][0], y: SPOT[k.i][1] }, 0.9)) { k.max = k.hp = Math.round(D * (3.6 + (k.i % 3) * 0.7)); k.cd = 1.6 + k.i * 0.3; up++; ev('rise', k.i); } }
    F.at -= dt; if (F.at <= 0) {
      let hitN = 0; for (const k of F.tk) { const p = { x: SPOT[k.i][0], y: SPOT[k.i][1] }; if (k.hp <= 0 || k.t < 0.3 || !near(S, p, reach(S))) continue; const d = Math.min(k.hp, D); k.hp -= d; F.loose[k.i] += d; hitN++; ev('slash', p, k.hp <= 0 ? 1 : 0, d); if (k.hp <= 0) k.wait = B ? 1.2 : 0.9; }
      if (B && B.hp > 0 && S.x < BOSS.x + 3.4) { B.hp -= D; const g = price(S) * Math.ceil(D * 0.5); S.cash += g; hitN++; ev('bhit', BOSS, g, D); if (B.hp <= 0) ev('bdead', BOSS); } F.at = hitN ? 0.24 : 0.05; if (hitN) ev('swing', S.face);
    }
    for (const k of F.tk) if (k.hp > 0 && k.t > 0.6) { const p = { x: SPOT[k.i][0], y: SPOT[k.i][1] }; if (near(S, p, 3.4) && (k.cd -= dt) <= 0) { k.cd = 2.6; F.tel.push({ i: k.i, x: S.x, y: S.y, t: 0.8 }); } }
    F.tel = F.tel.filter(q => { q.t -= dt; if (F.tk[q.i].hp <= 0) return false; if (q.t > 0) return true; const me = near(S, q, 0.95); ev('slam', { x: q.x, y: q.y }, me ? 1 : 0); if (me) { const p = SPOT[q.i], a = Math.atan2(S.y - p[1], S.x - p[0]); F.kx = Math.cos(a) * 9; F.ky = Math.sin(a) * 6; F.stun = 0.4; if (S.n) { const l = Math.ceil(S.n * 0.2); S.n -= l; if (S.carry === 'raw') F.loose[q.i] += l; if (!S.n) S.carry = ''; } } return false; });
    if (has(S, 'feed')) for (let c = Math.floor(S.fd = Math.min(20, (S.fd || 0) + dt * D * 1.6)), i = 0; c > 0; c--) { S.fd--; const j = F.loose.reduce((b, v, q) => (v > F.loose[b] ? q : b), 0), p = S.pots.reduce((a, b) => (b.in < a.in ? b : a)); if (F.loose[j] <= 0 || p.in >= IN_MAX) break; F.loose[j]--; p.in++; if (i++ % 3 === 0) ev('suck', j, S.pots.indexOf(p)); }
  }
  /* 三丁目：雪玉。押すと転がって、通った所の雪で大きくなる。機械へ入れると、全部が氷になる */
  const cell = (x, y) => { const F = FIELD[2], i = Math.floor((x - F.x0) / CELL), j = Math.floor((y - F.y0) / CELL); return i < 0 || j < 0 || i >= GW || j >= GH ? -1 : j * GW + i; };
  function snow(S, dt, ev) {
    const F = S.f, b = F.ball, Z = FIELD[2], M = ballMax(S), grow = dt / (has(S, 'feed') ? 5 : 15); for (let i = 0; i < F.snow.length; i++) if (F.snow[i] < 1) F.snow[i] = Math.min(1, F.snow[i] + grow);
    if (b.wait > 0) { b.wait -= dt; if (b.wait <= 0) Object.assign(b, { x: -0.6, y: 8.6, m: 0, vx: 0, vy: 0, wait: 0 }); } else {
      const R = ballR(b.m), dx = b.x - S.x, dy = b.y - S.y, d = Math.hypot(dx, dy) || 0.01, need = R + 0.38, x0 = b.x, y0 = b.y; if (d < need && S.x < Z.x1 + 0.2) { b.x = S.x + (dx / d) * need; b.y = S.y + (dy / d) * need; b.vx = (b.x - x0) / dt; b.vy = (b.y - y0) / dt; const q = Math.hypot(b.vx, b.vy); if (q > 8) { b.vx *= 8 / q; b.vy *= 8 / q; } } else { b.x += b.vx * dt; b.y += b.vy * dt; const f = Math.exp(-dt * 2.6); b.vx *= f; b.vy *= f; }
      const near1 = near(b, HOP, R + 1.1); if (b.m > 6 && near1) { const n = Math.round(b.m); S.raw = Math.min(5000, S.raw + n); ev('dump', { x: b.x, y: b.y }, R, n); Object.assign(b, { wait: 0.7, m: 0 }); return; }
      b.x = Math.min(Z.x1 - R, Math.max(Z.x0 + R * 0.7, b.x)); b.y = Math.min(Z.y1 - R * 0.4, Math.max(Z.y0 + R * 0.6, b.y)); const q = Math.hypot(b.x - S.x, b.y - S.y) || 0.01; if (q < need - 0.02 && S.x < Z.x1) walk(S, b.x + ((S.x - b.x) / q) * need, b.y + ((S.y - b.y) / q) * need); /* 壁につまった玉には、押し返される */
      const mx = b.x - x0, my = b.y - y0, mv = Math.hypot(mx, my); if (mv > 0.0005) { b.roll += mv / R; b.dir = Math.atan2(my, mx); const g = GAIN[sawLv(S)]; let got = 0; for (let y = b.y - R * 0.75; y <= b.y + R * 0.75; y += CELL * 0.9) for (let x = b.x - R * 0.75; x <= b.x + R * 0.75; x += CELL * 0.9) { const c = cell(x, y); if (c >= 0 && F.snow[c] > 0.12 && (x - b.x) ** 2 + (y - b.y) ** 2 <= R * R * 0.6) { got += F.snow[c]; F.snow[c] = 0; } } if (got) { const was = b.m; b.m = Math.min(M, b.m + got * g); ev('roll', 0, b.m / M, got); if (was < M && b.m >= M) ev('full', { x: b.x, y: b.y }); } }
      for (const m of F.men) if (m.wait <= 0 && mv > 0.004 && near(b, m, R + 0.45)) { m.wait = 5; b.m = Math.min(M, b.m + M * 0.08); const g = price(S) * Math.ceil(M * 0.12); S.cash += g; ev('man', { x: m.x, y: m.y }, g); }
    }
    for (const m of F.men) if (m.wait > 0) { if ((m.wait -= dt) <= 0) { const a = Math.abs(Math.sin(S.t * 13.7 + m.d * 5)); m.x = Z.x0 + 1.2 + a * 9; m.y = Z.y0 + 1.2 + ((a * 77) % 1) * 6; } }
  }
  function step(S, dt, mv, calm) {
    if (S.push >= 1) return; S.f ??= field(S);
    S.t += dt; const ev = (k, a, b, n = 1) => S.ev.length < 200 && S.ev.push({ k, a, b, n });
    /* 歩く */
    const l = Math.hypot(mv.x, mv.y);
    if (l > 0.08) { const slow = S.f?.stun > 0 ? 0.25 : S.town === 2 && S.f.ball.wait <= 0 && near(S, S.f.ball, ballR(S.f.ball.m) + 0.5) ? 0.94 - ballR(S.f.ball.m) * 0.06 : 1, v = (has(S, 'foot') ? 7 : 5) * Math.min(1, l) * dt * slow; walk(S, S.x + (mv.x / l) * v, S.y + (mv.y / l) * v); if (Math.abs(mv.x) > 0.1) S.face = Math.sign(mv.x); S.walk += v; }
    if (S.x > 3.4) S.y = Math.min(ROOM.y1 - bow(S, S.x), S.y); /* 曲がった柵には、押し戻される */
    /* 切る */
    if (S.town === 1) tako(S, dt, ev); else if (S.town === 2) snow(S, dt, ev);
    if (!S.town && S.raw < RAW_MAX) { S.cut += cutRate(S) * dt; const n = Math.floor(S.cut); if (n) { S.cut -= n; S.raw += n; ev('cut', 0, 0, n); } }
    /* 自動で鍋へ */
    const flow = (k, rate) => { S[k] = Math.min(20, (S[k] || 0) + dt * rate); const n = Math.floor(S[k]); S[k] -= n; return n; };
    if (S.town === 2 || (!S.town && has(S, 'feed'))) for (let n = Math.min(S.raw, flow(S.town ? 'fe' : 'fd', S.town ? 160 : cutRate(S) * 0.8 + 8)); n > 0; n--) { const p = S.pots.reduce((a, b) => (b.in < a.in ? b : a)); if (p.in >= IN_MAX) break; S.raw--; p.in++; }
    /* 料理 */
    const fire = val(S, 'fire'); S.pots.forEach((p, k) => { if (p.in <= 0 || p.out >= OUT_MAX) return; p.p += dt * fire; const n = Math.min(p.in, Math.floor(p.p)); p.p = n < Math.floor(p.p) ? 0 : p.p - n; if (n) { p.in -= n; p.out += n; ev('cook', k, 0, n); } });
    /* 自動で窓口へ */
    const wins = has(S, 'win2') ? 2 : 1;
    if (has(S, 'line')) for (let n = flow('ln', 70); n > 0; n--) { const p = S.pots.reduce((a, b) => (b.out > a.out ? b : a)), w = wins > 1 && S.bar[1] < S.bar[0] ? 1 : 0; if (p.out <= 0) break; p.out--; S.bar[w]++; }
    /* 窓口：置いた分を、待っているおばけに一気に配る（たくさんあるほど速い） */
    for (let w = 0; w < wins; w++) { if (S.bar[w] <= 0) { S.q[w] = 0; continue; } S.q[w] += dt * Math.max(7, S.bar[w] * 2.6); const n = Math.min(S.bar[w], Math.floor(S.q[w])); if (n) { S.q[w] -= n; S.bar[w] -= n; S.bills[w] += n * price(S); S.served += n; S.push = Math.max(0, S.push - n / hold(S)); ev('serve', w, 0, n); } }
    if (!calm && S.t > GRACE && !S.f?.boss) { S.push += dt / rush(S); if (S.push >= 1) { S.push = 1; ev('break'); return; } }
    /* 持つ・置く・拾う（1つずつ、短い間をあけて） */
    S.cd -= dt;
    if (S.cd <= 0) {
      const C = cap(S), fast = Math.max(1, Math.round(C / 15)); let hit = false;
      const take = (kind, src, at, get) => { if (hit || (S.carry && S.carry !== kind) || S.n >= C) return; const n = Math.min(fast, C - S.n, get()); if (n > 0) { src(n); S.carry = kind; S.n += n; hit = true; ev('take', at, kind, n); } };
      const drop = (kind, put, at) => { if (hit || S.carry !== kind || S.n <= 0) return; const n = Math.min(fast, S.n); put(n); S.n -= n; if (!S.n) S.carry = ''; hit = true; ev('drop', at, kind, n); };
      S.pots.forEach((p, k) => { if (near(S, potIn(k), 1) || near(S, potOut(k), 1)) drop('raw', n => (p.in += n), potIn(k)); }); /* できた料理の前でも、材料は鍋に入る（手がふさがって困らないように） */ for (let w = 0; w < wins; w++) if (near(S, COUNTER[w], 1.9)) drop('dish', n => (S.bar[w] += n), COUNTER[w]);
      if (!S.town && near(S, PILE, 1.35)) take('raw', n => (S.raw -= n), PILE, () => S.raw); if (S.town === 1) SPOT.forEach((q, i) => near(S, { x: q[0], y: q[1] }, 2.3) && take('raw', n => (S.f.loose[i] -= n), { x: q[0], y: q[1] }, () => S.f.loose[i])); S.pots.forEach((p, k) => { if (near(S, potOut(k), 1)) take('dish', n => (p.out -= n), potOut(k), () => p.out); });
      if (hit) S.cd = 0.042;
    }
    /* 葉っぱは、近くにいると吸いこまれる（一度に全部ではなく、流れるように） */
    S.vac = (S.vac || 0) - dt; if (S.vac <= 0) for (let w = 0; w < 2; w++) if (S.bills[w] > 0 && near(S, { x: CASH[w].x, y: CASH[w].y - bow(S, CASH[w].x) }, 2.5)) { const p = price(S), n = Math.min(S.bills[w], Math.max(p * 4, Math.ceil((S.bills[w] * 0.3) / p) * p)); S.bills[w] -= n; S.cash += n; S.vac = 0.075; ev('cash', w, n, Math.ceil(n / p)); }
    /* 印の上に立つと、葉っぱを払う */
    for (const u of pads(S)) {
      if (S.cash <= 0 || !near(S, padAt(u), 0.95)) continue; const c = cost(S, u), done = S.paid[u.id] || 0, n = Math.min(S.cash, c - done, Math.max(1, Math.ceil((c / 0.75) * dt))); S.cash -= n; S.paid[u.id] = done + n; ev('pay', padAt(u), S.paid[u.id] / c);
      if (S.paid[u.id] >= c) { S.up.push(u.id); delete S.paid[u.id]; if (u.id === 'pot2' || u.id === 'pot3') S.pots.push({ in: 0, out: 0, p: 0 }); if (u.id === 'help') S.helper = { x: 8.7, y: 10, n: 0, job: '' }; ev('up', padAt(u), u.id); if (!u.last) S.ck = JSON.parse(JSON.stringify({ ...S, ck: null, f: null, ev: [] })); if (S.town === 1 && u.last) { const h = dmg(S) * 80; S.f.boss = { hp: h, max: h }; } }
      break;
    }
    /* お手伝い：葉っぱの回収・料理運び・材料運びから、いちばん急ぐ仕事をえらぶ。仕事がなければ、窓口のそばで待つ */
    const H = S.helper;
    if (H) {
      const HC = 40, p1 = price(S), cw = w => ({ x: CASH[w].x + 0.5, y: CASH[w].y - 0.5 - bow(S, CASH[w].x) }); H.vac = (H.vac || 0) - dt;
      if (H.vac <= 0) for (let w = 0; w < 2; w++) if (S.bills[w] > 0 && near(H, cw(w), 1.7)) { const n = Math.min(S.bills[w], Math.max(p1 * 4, Math.ceil((S.bills[w] * 0.3) / p1) * p1)); S.bills[w] -= n; S.cash += n; H.vac = 0.075; if (S.ev.length < 200) S.ev.push({ k: 'cash', a: w, b: n, n: Math.ceil(n / p1), h: 1 }); }
      if (!H.job || H.job === 'rest') {
        H.k = S.pots.reduce((b, p, k) => (p.out > S.pots[b].out ? k : b), 0); H.w = wins > 1 && S.bar[1] < S.bar[0] ? 1 : 0; H.m = S.pots.reduce((b, p, k) => (p.in < S.pots[b].in ? k : b), 0); const out = S.pots[H.k].out, c = S.bills[1] > S.bills[0] ? 1 : 0;
        if (H.n) H.job = H.kind === 'raw' ? 'pot' : 'bar'; else if (S.bills[c] >= p1 * 25) { H.job = 'cash'; H.w = c; } else if (out >= 20) H.job = 'dish'; else if (!has(S, 'feed') && S.pots[H.m].in < 40 && (S.town ? S.town === 1 && S.f.loose.some((v, i) => v >= 10 && ((H.sp = i), true)) : S.raw >= 10)) H.job = 'raw'; else if (S.bills[c] >= p1 * 3) { H.job = 'cash'; H.w = c; } else if (out >= 6 && !has(S, 'line')) H.job = 'dish'; else H.job = 'rest';
      }
      const g = { cash: () => cw(H.w), dish: () => ({ x: potOut(H.k).x, y: potOut(H.k).y + 0.75 }), raw: () => (S.town ? { x: SPOT[H.sp || 0][0] + 0.6, y: SPOT[H.sp || 0][1] + 0.5 } : { x: PILE.x + 0.5, y: PILE.y }), pot: () => ({ x: potIn(H.m).x, y: potIn(H.m).y + 0.75 }), bar: () => ({ x: COUNTER[H.w].x + 0.7, y: COUNTER[H.w].y - 1 - bow(S, COUNTER[H.w].x) }), rest: () => ({ x: 8.7, y: 10.3 }) }[H.job]();
      const dx = g.x - H.x, dy = g.y - H.y, d = Math.hypot(dx, dy), v = 4.8 * dt;
      if (d > (H.job === 'rest' ? 0.6 : 0.2)) { H.x += (dx / d) * Math.min(v, d); H.y += (dy / d) * Math.min(v, d); H.walk = (H.walk || 0) + v; if (Math.abs(dx) > 0.3) H.face = Math.sign(dx); }
      else {
        H.cd = (H.cd || 0) - dt; if (H.cd <= 0) {
          H.cd = 0.05; const p = S.pots[H.k], q = S.pots[H.m];
          if (H.job === 'cash') { if (S.bills[H.w] <= 0) H.job = ''; }
          else if (H.job === 'dish') { const n = Math.min(4, p.out, HC - H.n); p.out -= n; H.n += n; H.kind = 'dish'; if (n <= 0) H.job = H.n ? 'bar' : ''; }
          else if (H.job === 'raw') { const n = Math.min(4, S.town ? S.f.loose[H.sp || 0] : S.raw, HC - H.n); if (S.town) S.f.loose[H.sp || 0] -= n; else S.raw -= n; H.n += n; H.kind = 'raw'; if (n <= 0) H.job = H.n ? 'pot' : ''; }
          else if (H.job === 'bar' || H.job === 'pot') { const n = Math.min(6, H.n); H.n -= n; H.job === 'bar' ? (S.bar[H.w] += n) : (q.in += n); if (!H.n) H.job = ''; }
        }
      }
    }
  }
  /* はじめての人への矢印：次に行く所 */
  const src = S => { if (!S.town) return PILE; if (S.town === 2) { const b = S.f.ball; return b.m > ballMax(S) * 0.7 ? HOP : b; } const t = S.f.tk.filter(k => k.hp > 0 || S.f.loose[k.i] > 0).map(k => ({ x: SPOT[k.i][0], y: SPOT[k.i][1] })).sort((a, b) => Math.hypot(a.x - S.x, a.y - S.y) - Math.hypot(b.x - S.x, b.y - S.y)); return t[0] || { x: 0, y: 8 }; };
  function hint(S) {
    if (S.f?.boss) return S.f.boss.hp > 0 ? { x: BOSS.x + 1.6, y: BOSS.y + 1.5 } : null; S.f ??= field(S);
    if (S.up.length >= (S.town ? 3 : 4)) return null; const P = pads(S), u = P.find(u => S.cash >= cost(S, u) - (S.paid[u.id] || 0)); if (u) return padAt(u); if (S.bills[0] >= 40) return CASH[0];
    if (S.carry === 'raw') { const k = S.pots.reduce((b, p, k) => (p.in < S.pots[b].in ? k : b), 0); return S.n >= cap(S) * 0.7 || (!S.town && S.raw < 2) ? potIn(k) : near(S, S.town ? src(S) : PILE, 2.4) ? null : potIn(k); }
    if (S.carry === 'dish') return COUNTER[0]; const k = S.pots.findIndex(p => p.out >= 6); return k >= 0 ? potOut(k) : S.pots.some(p => p.in > 3) ? (S.bills[0] ? CASH[0] : null) : src(S);
  }
  const next = S => fresh((S.town + 1) % TOWN.length, S.lap + (S.town + 1 >= TOWN.length ? 1 : 0), S);
  const ok = S => !!S && S.v === 1 && Number.isInteger(S.town) && !!TOWN[S.town] && Number.isInteger(S.lap) && S.lap > 0 && S.lap < 1000 && [S.x, S.y, S.n, S.cash, S.raw, S.cut, S.served, S.t].every(Number.isFinite) && (S.push === undefined || (Number.isFinite(S.push) && S.push >= 0 && S.push < 1)) && (S.ck == null || (S.ck.ck == null && ok(S.ck))) && Array.isArray(S.pots) && S.pots.length > 0 && S.pots.length < 4 && S.pots.every(p => p && [p.in, p.out, p.p].every(Number.isFinite)) && ['bar', 'bills', 'q'].every(k => Array.isArray(S[k]) && S[k].length === 2 && S[k].every(Number.isFinite)) && Array.isArray(S.up) && S.up.every(i => UP.some(u => u.id === i)) && !!S.paid && typeof S.paid === 'object' && ['', 'raw', 'dish'].includes(S.carry);
  return { ROOM, PILE, COUNTER, CASH, POTX, potIn, potOut, TOWN, UP, padAt, pads, cost, price, cap, has, sawLv, cutRate, lv, val, LV, RAW_MAX, fresh, step, hint, next, retry, bow, rush, hold, field, FIELD, SPOT, BOSS, HOP, CELL, GW, GH, ballR, ballMax, BALL, DMG, dmg, reach, nameOf, ok, near, PILE_MAX };
})();
if (typeof module === 'object') module.exports = Ob;
