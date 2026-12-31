/* おばけ横丁 — game.js：店の動き（画面のことは書かない。画面なしでも動く。画面は app.js）
 * 長さの単位は「歩幅」。x は右、y は手前。店の床は ROOM の中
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
    return L.map(u => { if (u.at) return u; let n = S.sl[u.id]; if (!SLOT[n]) { const use = Object.values(S.sl); n = S.sl[u.id] = [0, 1, 2].find(k => !use.includes(k)) ?? 0; } return { ...u, at: SLOT[n] }; });
  }
  /* 柵：待たせるほど、おばけに押されて曲がる（push 0〜1。1でこわれる）。放っておくと rush 秒でこわれる（時間がたつほど短い）。持てるだけ1回運ぶと、だいたいまっすぐに戻る
   * ease … こわれた回数。やり直すたびに、すこしだけ勢いが弱まる */
  const rush = S => Math.max(12, 29 - (S.t / 60) * 3.3) * (has(S, 'fence') ? 1.45 : 1) * 1.15 ** Math.min(6, S.ease) * (S.town || S.lap > 1 ? 1 : 1.15), hold = S => cap(S) * 1.15, GRACE = 12;
  const bow = (S, x) => 2 * Math.pow(Math.min(1, S.push), 0.8) * Math.sin(Math.PI * Math.min(1, Math.max(0, (x - 3.4) / 10.9)));
  /* やり直す所：最後に広げた時の店（なければ、この町のはじめ） */
  const retry = S => { const c = S.ck ? JSON.parse(JSON.stringify(S.ck)) : fresh(S.town, S.lap, S); return { ...c, push: 0, ease: S.ease + 1, ck: S.ck, ev: [] }; };
  const PILE_MAX = 260, RAW_MAX = 900, IN_MAX = 160, OUT_MAX = 500;

  /* calm … 柵が押されない（題の画面の、うしろで動いている店） */
  function step(S, dt, mv, calm) {
    if (S.push >= 1) return;
    S.t += dt; const ev = (k, a, b, n = 1) => S.ev.length < 200 && S.ev.push({ k, a, b, n });
    /* 歩く */
    const l = Math.hypot(mv.x, mv.y);
    if (l > 0.08) { const v = (has(S, 'foot') ? 7 : 5) * Math.min(1, l) * dt; S.x = Math.min(ROOM.x1, Math.max(ROOM.x0, S.x + (mv.x / l) * v)); S.y = Math.max(ROOM.y0 + 2.2, S.y + (mv.y / l) * v); if (Math.abs(mv.x) > 0.1) S.face = Math.sign(mv.x); S.walk += v; }
    S.y = Math.min(ROOM.y1 - bow(S, S.x), S.y); /* 曲がった柵には、押し戻される */
    /* 切る */
    if (S.raw < RAW_MAX) { S.cut += cutRate(S) * dt; const n = Math.floor(S.cut); if (n) { S.cut -= n; S.raw += n; ev('cut', 0, 0, n); } }
    /* 自動で鍋へ */
    const flow = (k, rate) => { S[k] = Math.min(20, (S[k] || 0) + dt * rate); const n = Math.floor(S[k]); S[k] -= n; return n; };
    if (has(S, 'feed')) for (let n = Math.min(S.raw, flow('fd', cutRate(S) * 0.8 + 8)); n > 0; n--) { const p = S.pots.reduce((a, b) => (b.in < a.in ? b : a)); if (p.in >= IN_MAX) break; S.raw--; p.in++; }
    /* 料理 */
    const fire = val(S, 'fire'); S.pots.forEach((p, k) => { if (p.in <= 0 || p.out >= OUT_MAX) return; p.p += dt * fire; const n = Math.min(p.in, Math.floor(p.p)); p.p = n < Math.floor(p.p) ? 0 : p.p - n; if (n) { p.in -= n; p.out += n; ev('cook', k, 0, n); } });
    /* 自動で窓口へ */
    const wins = has(S, 'win2') ? 2 : 1;
    if (has(S, 'line')) for (let n = flow('ln', 70); n > 0; n--) { const p = S.pots.reduce((a, b) => (b.out > a.out ? b : a)), w = wins > 1 && S.bar[1] < S.bar[0] ? 1 : 0; if (p.out <= 0) break; p.out--; S.bar[w]++; }
    /* 窓口：置いた分を、待っているおばけに一気に配る（たくさんあるほど速い） */
    for (let w = 0; w < wins; w++) { if (S.bar[w] <= 0) { S.q[w] = 0; continue; } S.q[w] += dt * Math.max(7, S.bar[w] * 2.6); const n = Math.min(S.bar[w], Math.floor(S.q[w])); if (n) { S.q[w] -= n; S.bar[w] -= n; S.bills[w] += n * price(S); S.served += n; S.push = Math.max(0, S.push - n / hold(S)); ev('serve', w, 0, n); } }
    if (!calm && S.t > GRACE) { S.push += dt / rush(S); if (S.push >= 1) { S.push = 1; ev('break'); return; } }
    /* 持つ・置く・拾う（1つずつ、短い間をあけて） */
    S.cd -= dt;
    if (S.cd <= 0) {
      const C = cap(S), fast = Math.max(1, Math.round(C / 15)); let hit = false;
      const take = (kind, src, at, get) => { if (hit || (S.carry && S.carry !== kind) || S.n >= C) return; const n = Math.min(fast, C - S.n, get()); if (n > 0) { src(n); S.carry = kind; S.n += n; hit = true; ev('take', at, kind, n); } };
      const drop = (kind, put, at) => { if (hit || S.carry !== kind || S.n <= 0) return; const n = Math.min(fast, S.n); put(n); S.n -= n; if (!S.n) S.carry = ''; hit = true; ev('drop', at, kind, n); };
      S.pots.forEach((p, k) => { if (near(S, potIn(k), 1) || near(S, potOut(k), 1)) drop('raw', n => (p.in += n), potIn(k)); }); /* できた料理の前でも、材料は鍋に入る（手がふさがって困らないように） */ for (let w = 0; w < wins; w++) if (near(S, COUNTER[w], 1.9)) drop('dish', n => (S.bar[w] += n), COUNTER[w]);
      if (near(S, PILE, 1.35)) take('raw', n => (S.raw -= n), PILE, () => S.raw); S.pots.forEach((p, k) => { if (near(S, potOut(k), 1)) take('dish', n => (p.out -= n), potOut(k), () => p.out); });
      if (hit) S.cd = 0.042;
    }
    /* 葉っぱは、近くにいると吸いこまれる（一度に全部ではなく、流れるように） */
    S.vac = (S.vac || 0) - dt; if (S.vac <= 0) for (let w = 0; w < 2; w++) if (S.bills[w] > 0 && near(S, { x: CASH[w].x, y: CASH[w].y - bow(S, CASH[w].x) }, 2.5)) { const p = price(S), n = Math.min(S.bills[w], Math.max(p * 4, Math.ceil((S.bills[w] * 0.3) / p) * p)); S.bills[w] -= n; S.cash += n; S.vac = 0.075; ev('cash', w, n, Math.ceil(n / p)); }
    /* 印の上に立つと、葉っぱを払う */
    for (const u of pads(S)) {
      if (S.cash <= 0 || !near(S, padAt(u), 0.95)) continue; const c = cost(S, u), done = S.paid[u.id] || 0, n = Math.min(S.cash, c - done, Math.max(1, Math.ceil((c / 0.75) * dt))); S.cash -= n; S.paid[u.id] = done + n; ev('pay', padAt(u), S.paid[u.id] / c);
      if (S.paid[u.id] >= c) { S.up.push(u.id); delete S.paid[u.id]; if (u.id === 'pot2' || u.id === 'pot3') S.pots.push({ in: 0, out: 0, p: 0 }); if (u.id === 'help') S.helper = { x: 8.7, y: 10, n: 0, job: '' }; ev('up', padAt(u), u.id); if (!u.last) S.ck = JSON.parse(JSON.stringify({ ...S, ck: null, ev: [] })); }
      break;
    }
    /* お手伝い：葉っぱの回収・料理運び・材料運びから、いちばん急ぐ仕事をえらぶ。仕事がなければ、窓口のそばで待つ */
    const H = S.helper;
    if (H) {
      const HC = 40, p1 = price(S), cw = w => ({ x: CASH[w].x + 0.5, y: CASH[w].y - 0.5 - bow(S, CASH[w].x) }); H.vac = (H.vac || 0) - dt;
      if (H.vac <= 0) for (let w = 0; w < 2; w++) if (S.bills[w] > 0 && near(H, cw(w), 1.7)) { const n = Math.min(S.bills[w], Math.max(p1 * 4, Math.ceil((S.bills[w] * 0.3) / p1) * p1)); S.bills[w] -= n; S.cash += n; H.vac = 0.075; if (S.ev.length < 200) S.ev.push({ k: 'cash', a: w, b: n, n: Math.ceil(n / p1), h: 1 }); }
      if (!H.job || H.job === 'rest') {
        H.k = S.pots.reduce((b, p, k) => (p.out > S.pots[b].out ? k : b), 0); H.w = wins > 1 && S.bar[1] < S.bar[0] ? 1 : 0; H.m = S.pots.reduce((b, p, k) => (p.in < S.pots[b].in ? k : b), 0); const out = S.pots[H.k].out, c = S.bills[1] > S.bills[0] ? 1 : 0;
        if (H.n) H.job = H.kind === 'raw' ? 'pot' : 'bar'; else if (S.bills[c] >= p1 * 25) { H.job = 'cash'; H.w = c; } else if (out >= 20) H.job = 'dish'; else if (!has(S, 'feed') && S.raw >= 10 && S.pots[H.m].in < 40) H.job = 'raw'; else if (S.bills[c] >= p1 * 3) { H.job = 'cash'; H.w = c; } else if (out >= 6 && !has(S, 'line')) H.job = 'dish'; else H.job = 'rest';
      }
      const g = { cash: () => cw(H.w), dish: () => ({ x: potOut(H.k).x, y: potOut(H.k).y + 0.75 }), raw: () => ({ x: PILE.x + 0.5, y: PILE.y }), pot: () => ({ x: potIn(H.m).x, y: potIn(H.m).y + 0.75 }), bar: () => ({ x: COUNTER[H.w].x + 0.7, y: COUNTER[H.w].y - 1 - bow(S, COUNTER[H.w].x) }), rest: () => ({ x: 8.7, y: 10.3 }) }[H.job]();
      const dx = g.x - H.x, dy = g.y - H.y, d = Math.hypot(dx, dy), v = 4.8 * dt;
      if (d > (H.job === 'rest' ? 0.6 : 0.2)) { H.x += (dx / d) * Math.min(v, d); H.y += (dy / d) * Math.min(v, d); H.walk = (H.walk || 0) + v; if (Math.abs(dx) > 0.3) H.face = Math.sign(dx); }
      else {
        H.cd = (H.cd || 0) - dt; if (H.cd <= 0) {
          H.cd = 0.05; const p = S.pots[H.k], q = S.pots[H.m];
          if (H.job === 'cash') { if (S.bills[H.w] <= 0) H.job = ''; }
          else if (H.job === 'dish') { const n = Math.min(4, p.out, HC - H.n); p.out -= n; H.n += n; H.kind = 'dish'; if (n <= 0) H.job = H.n ? 'bar' : ''; }
          else if (H.job === 'raw') { const n = Math.min(4, S.raw, HC - H.n); S.raw -= n; H.n += n; H.kind = 'raw'; if (n <= 0) H.job = H.n ? 'pot' : ''; }
          else if (H.job === 'bar' || H.job === 'pot') { const n = Math.min(6, H.n); H.n -= n; H.job === 'bar' ? (S.bar[H.w] += n) : (q.in += n); if (!H.n) H.job = ''; }
        }
      }
    }
  }
  /* はじめての人への矢印：次に行く所 */
  function hint(S) {
    if (S.up.length >= 4) return null; const P = pads(S), u = P.find(u => S.cash >= cost(S, u) - (S.paid[u.id] || 0)); if (u) return padAt(u); if (S.bills[0] >= 40) return CASH[0];
    if (S.carry === 'raw') { const k = S.pots.reduce((b, p, k) => (p.in < S.pots[b].in ? k : b), 0); return S.n >= cap(S) * 0.7 || S.raw < 2 ? potIn(k) : near(S, PILE, 1.8) ? null : potIn(k); }
    if (S.carry === 'dish') return COUNTER[0]; const k = S.pots.findIndex(p => p.out >= 6); return k >= 0 ? potOut(k) : S.pots.some(p => p.in > 3) ? (S.bills[0] ? CASH[0] : null) : PILE;
  }
  const next = S => fresh((S.town + 1) % TOWN.length, S.lap + (S.town + 1 >= TOWN.length ? 1 : 0), S);
  const ok = S => !!S && S.v === 1 && Number.isInteger(S.town) && !!TOWN[S.town] && Number.isInteger(S.lap) && S.lap > 0 && S.lap < 1000 && [S.x, S.y, S.n, S.cash, S.raw, S.cut, S.served, S.t].every(Number.isFinite) && (S.push === undefined || (Number.isFinite(S.push) && S.push >= 0 && S.push < 1)) && (S.ck == null || (S.ck.ck == null && ok(S.ck))) && Array.isArray(S.pots) && S.pots.length > 0 && S.pots.length < 4 && S.pots.every(p => p && [p.in, p.out, p.p].every(Number.isFinite)) && ['bar', 'bills', 'q'].every(k => Array.isArray(S[k]) && S[k].length === 2 && S[k].every(Number.isFinite)) && Array.isArray(S.up) && S.up.every(i => UP.some(u => u.id === i)) && !!S.paid && typeof S.paid === 'object' && ['', 'raw', 'dish'].includes(S.carry);
  return { ROOM, PILE, COUNTER, CASH, POTX, potIn, potOut, TOWN, UP, padAt, pads, cost, price, cap, has, sawLv, cutRate, lv, val, LV, RAW_MAX, fresh, step, hint, next, retry, bow, rush, hold, ok, near, PILE_MAX };
})();
if (typeof module === 'object') module.exports = Ob;
