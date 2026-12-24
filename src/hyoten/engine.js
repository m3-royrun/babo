/* 氷点 — engine.js：ルールの本体（画面とは独立。画面なしの自動プレイでも同じものを使う）
 * 冒険のようす S はただのデータ（JSON にして端末に保存し、途中から続けられる）。乱数も S.r に入っている
 * 進め方：Hy.act(S, 手) が S を書きかえ、起きたことの一覧（演出用）を返す。できない手は null
 * 温度：氷・雪のカードで下がり、火で上がる。番のはじめに1度ずつ0度にもどる
 *   3度以上 … 火のダメージ+3 ／ -4度以下 … 氷+2・積雪がへらない ／ -7度以下 … 氷+4、番の終わりに2ダメージ ／ -10度 … 氷+6、番の終わりに5ダメージ */
const Hy = (() => {
  const TMIN = -10, TMAX = 5, HAND = 10, LAYERS = 9;
  const TYPE = { i: '氷', s: '雪', w: '風', f: '火' };

  /* ---------- カード ----------
   * n 名前 ／ t 種類 ／ c 気力 ／ d 温度の変化 ／ g 1=敵1体をえらぶ ／ r めずらしさ 0（はじめから）1 2 3 ／ x 1=使うと、その戦いの間はなくなる
   * fx 効果 [動き, 数, 数2]… ／ up 強化した時に変わる所 ／ lk はじめは出てこないカードの、出てくる順番 */
  const C = {
    tsurara: { n: 'つらら', t: 'i', c: 1, d: -1, g: 1, r: 0, fx: [['dmg', 6]], up: { fx: [['dmg', 9]] } },
    kabe: { n: '氷の壁', t: 'i', c: 1, d: -1, r: 0, fx: [['blk', 6]], up: { fx: [['blk', 9]] } },
    kooru: { n: 'こおらせる', t: 'i', c: 1, d: -2, g: 1, r: 1, fx: [['dmg', 3], ['frost', 3]], up: { fx: [['dmg', 5], ['frost', 4]] } },
    yari: { n: '氷の槍', t: 'i', c: 2, d: -2, g: 1, r: 1, fx: [['dmg', 16]], up: { fx: [['dmg', 22]] } },
    atsui: { n: '厚い氷', t: 'i', c: 2, d: -2, r: 1, fx: [['blk', 14]], up: { fx: [['blk', 19]] } },
    yaiba: { n: '氷のやいば', t: 'i', c: 1, d: -1, g: 1, r: 1, fx: [['dmg', 4, 2]], up: { fx: [['dmg', 4, 3]] } },
    iki: { n: '白い息', t: 'i', c: 1, d: -2, r: 1, fx: [['afrost', 2], ['blk', 4]], up: { fx: [['afrost', 3], ['blk', 5]] } },
    hibi: { n: 'ひび割れ', t: 'i', c: 1, d: -1, g: 1, r: 2, lk: 1, fx: [['crack', 9]], up: { fx: [['crack', 13]] } },
    usu: { n: '薄氷', t: 'i', c: 0, d: -1, r: 2, fx: [['blk', 4]], up: { fx: [['blk', 7]] } },
    kooriduke: { n: '氷づけ', t: 'i', c: 2, d: -3, g: 1, r: 3, lk: 5, x: 1, fx: [['frost', 8], ['blk', 8]], up: { c: 1 } },
    yukidama: { n: '雪玉', t: 's', c: 1, d: -1, g: 1, r: 1, fx: [['dmg', 4], ['snow', 3]], up: { fx: [['dmg', 6], ['snow', 4]] } },
    shinshin: { n: 'しんしんと', t: 's', c: 1, d: -1, g: 1, r: 1, fx: [['snow', 5]], up: { fx: [['snow', 7]] } },
    nadare: { n: 'なだれ', t: 's', c: 2, d: 0, g: 1, r: 2, fx: [['slide', 4]], up: { fx: [['slide', 5]] } },
    yukikaki: { n: '雪かき', t: 's', c: 1, d: 0, r: 2, fx: [['blksnow', 5]], up: { fx: [['blksnow', 8]] } },
    fubuki: { n: '吹雪', t: 's', c: 2, d: -2, r: 2, fx: [['admg', 6], ['asnow', 5]], up: { fx: [['admg', 8], ['asnow', 7]] } },
    kamakura: { n: 'かまくら', t: 's', c: 2, d: -1, r: 2, lk: 2, fx: [['blk', 10], ['later', 8]], up: { fx: [['blk', 13], ['later', 11]] } },
    neyuki: { n: '根雪', t: 's', c: 1, d: -1, r: 3, lk: 6, x: 1, fx: [['keep', 2]], up: { fx: [['keep', 3]] } },
    oikaze: { n: '追い風', t: 'w', c: 1, d: 0, r: 0, fx: [['draw', 2]], up: { fx: [['draw', 3]] } },
    kakeru: { n: 'かけぬける', t: 'w', c: 0, d: 0, g: 1, r: 1, fx: [['dmg', 3], ['draw', 1]], up: { fx: [['dmg', 6], ['draw', 1]] } },
    tsumuji: { n: 'つむじ風', t: 'w', c: 1, d: 0, r: 1, fx: [['admg', 7]], up: { fx: [['admg', 10]] } },
    kawasu: { n: '身をかわす', t: 'w', c: 1, d: 0, r: 1, fx: [['blk', 6], ['draw', 1]], up: { fx: [['blk', 9], ['draw', 1]] } },
    mukai: { n: '向かい風', t: 'w', c: 1, d: 0, g: 1, r: 2, fx: [['weak', 2], ['blk', 5]], up: { fx: [['weak', 3], ['blk', 7]] } },
    shinkokyu: { n: '深呼吸', t: 'w', c: 0, d: 0, r: 2, lk: 3, x: 1, fx: [['en', 1], ['draw', 1]], up: { fx: [['en', 2], ['draw', 1]] } },
    tsuranaru: { n: '連なる風', t: 'w', c: 1, d: 0, g: 1, r: 3, lk: 7, fx: [['chain', 3]], up: { fx: [['chain', 4]] } },
    taimatsu: { n: 'たいまつ', t: 'f', c: 1, d: 2, g: 1, r: 0, fx: [['dmg', 9]], up: { fx: [['dmg', 13]] } },
    takibi: { n: '焚き火', t: 'f', c: 1, d: 3, r: 2, x: 1, fx: [['heal', 5]], up: { fx: [['heal', 8]] } },
    atatameru: { n: 'あたためる', t: 'f', c: 0, d: 3, r: 1, fx: [['blk', 3], ['draw', 1]], up: { fx: [['blk', 6], ['draw', 1]] } },
    hibashira: { n: '火柱', t: 'f', c: 2, d: 4, g: 1, r: 1, fx: [['dmg', 23]], up: { fx: [['dmg', 31]] } },
    joki: { n: '蒸気', t: 'f', c: 2, d: 0, g: 1, r: 2, lk: 4, fx: [['steam', 5]], up: { fx: [['steam', 6]] } },
    moesakaru: { n: '燃えさかる', t: 'f', c: 3, d: 5, r: 3, lk: 8, fx: [['admg', 28], ['melt', 0]], up: { fx: [['admg', 37], ['melt', 0]] } },
    /* 敵に入れられるじゃまなカード（もらえるカードには出てこない） */
    kajikami: { n: 'かじかみ', t: 'z', c: 9, d: 0, r: 9, fx: [] },
  };
  const START = ['tsurara', 'tsurara', 'tsurara', 'tsurara', 'kabe', 'kabe', 'kabe', 'kabe', 'taimatsu', 'oikaze'];
  const POOL = Object.keys(C).filter(k => C[k].r > 0 && C[k].r < 9);
  const LOCKED = POOL.filter(k => C[k].lk).sort((a, b) => C[a].lk - C[b].lk);
  const card = c => { const b = C[c.id]; return c.up ? { ...b, ...b.up, n: b.n + '＋' } : b; };

  /* ---------- 道具 ---------- */
  const R = {
    coat: { n: '毛皮のコート', tx: '寒さで受けるダメージが2へる' },
    thermo: { n: '古い温度計', tx: '戦いが-3度から始まる' },
    pick: { n: 'ピッケル', tx: '戦いで最初の攻撃のダメージ+8' },
    yutanpo: { n: '湯たんぽ', tx: '戦いに勝つたび、体力が5回復' },
    goggle: { n: 'ゴーグル', tx: '戦いの最初の番に、2枚多く引く' },
    hiuchi: { n: '火打ち石', tx: '火のカードのダメージ+3' },
    kessho: { n: '雪の結晶', tx: '敵にあたえる霜+1' },
    muffler: { n: '赤いマフラー', tx: '1つの番で4枚目のカードを使うと、守り+6' },
  };

  /* ---------- 敵 ----------
   * th こおるまでの霜 ／ ai(e, B, S) → 次の動き { n 名前, a 攻撃, x 回数, b 守り, s 攻撃力アップ, c 温度, j じゃまなカード } */
  const K = {
    wolf: { n: 'ユキオオカミ', hp: [22, 26], th: 4, ai: e => [{ n: 'かみつく', a: 8 }, { n: 'つめ', a: 4, x: 2 }, { n: '遠ぼえ', b: 5, s: 2 }, { n: 'かみつく', a: 8 }][(e.st + e.of) % 4] },
    monkey: { n: 'ユキザル', hp: [31, 36], th: 5, ai: e => [{ n: '雪玉なげ', a: 7, j: 1 }, { n: 'ひっかく', a: 12 }, { n: 'みがまえる', a: 6, b: 7 }][(e.st + e.of) % 3] },
    owl: { n: 'フブキフクロウ', hp: [28, 32], th: 4, ai: e => [{ n: '冷たい羽ばたき', a: 6, c: -3 }, { n: '急降下', a: 13 }, { n: '羽の盾', b: 9, c: -2 }][(e.st + e.of) % 3] },
    bear: { n: 'シロクマ', hp: [50, 56], th: 6, ai: e => [{ n: 'なぎはらう', a: 9 }, { n: '立ち上がる', b: 9 }, { n: 'ふりおろす', a: 18 }][e.st % 3] },
    giant: { n: '氷の巨人', hp: [84, 90], th: 7, ai: e => [{ n: '氷のよろい', b: 13, s: 1 }, { n: 'こぶし', a: 12 }, { n: '地ひびき', a: 6, x: 2, c: -2 }, { n: '岩をおとす', a: 19 }][e.st % 4] },
    nushi: {
      n: '山の主', hp: [150, 150], th: 9,
      ai: e => (e.ph2
        ? [{ n: '猛吹雪', a: 5, x: 3, c: -3 }, { n: '角でつらぬく', a: 21 }, { n: '雪けむり', b: 14, s: 2, c: -2 }]
        : [{ n: 'にらむ', s: 1, j: 2 }, { n: '角でつらぬく', a: 15 }, { n: 'ふみならす', a: 6, x: 2, b: 8 }, { n: '吹きおろし', a: 10, c: -3 }])[e.st % (e.ph2 ? 3 : 4)],
    },
  };
  /* 出てくる敵の組み合わせ（段ごと） */
  const FOE = l => (l < 1 ? [['wolf'], ['monkey'], ['owl']] : l < 4 ? [['wolf', 'wolf'], ['monkey'], ['owl'], ['owl', 'wolf']] : l < 6 ? [['wolf', 'wolf'], ['bear'], ['owl', 'monkey']] : [['bear'], ['wolf', 'wolf', 'wolf'], ['owl', 'monkey'], ['bear', 'owl']]);

  /* ---------- できごと ---------- */
  const EV = {
    lake: { n: '凍った湖', tx: '湖のまん中に、だれかの荷物が残っている。氷はうすい。', op: [{ n: '取りに行く', tx: '体力-7、道具を1つもらう', k: 'relic', hp: -7 }, { n: '岸を歩く', tx: '体力が6回復', hp: 6 }] },
    hut: { n: '古い山小屋', tx: '風をよけられそうだ。かべに古い地図がはってある。', op: [{ n: 'ひと休みする', tx: '体力が12回復', hp: 12 }, { n: '地図を写す', tx: 'めずらしいカードを1枚えらぶ', k: 'rare' }] },
    bag: { n: '重い荷物', tx: '足が雪にしずむ。何かを置いていくか、手入れをするか。', op: [{ n: '荷を軽くする', tx: 'カードを1枚すてる', k: 'cut' }, { n: '手入れする', tx: 'カードを1枚強化する', k: 'up' }] },
    aurora: { n: 'オーロラ', tx: '風がやんで、空がゆっくり光りはじめた。', op: [{ n: 'ながめる', tx: '最大体力+5', mx: 5 }, { n: '願いごとをする', tx: 'カードを1枚、ちがうカードに変える', k: 'swap' }] },
  };

  /* ---------- 乱数 ---------- */
  const rnd = S => { S.r = (S.r + 0x6d2b79f5) | 0; let t = Math.imul(S.r ^ (S.r >>> 15), 1 | S.r); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (S, L) => L[Math.floor(rnd(S) * L.length)];
  const shuf = (S, L) => { for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(rnd(S) * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } return L; };

  /* ---------- 山道 ---------- */
  function makeMap(S) {
    const M = [];
    for (let l = 0; l < LAYERS; l++) {
      const cs = l === 0 || l === LAYERS - 1 ? [0, 1, 2] : rnd(S) < 0.45 ? [0, 1, 2] : shuf(S, [0, 1, 2]).slice(0, 2).sort();
      M.push([0, 1, 2].map(c => (cs.includes(c) ? { k: 'fight', to: [] } : null)));
    }
    for (let l = 0; l < LAYERS; l++) for (const [c, n] of M[l].entries()) if (n) {
      const x = rnd(S);
      n.k = l === 0 ? 'fight' : l === LAYERS - 1 ? 'rest' : l === 4 ? 'relic' : x < 0.5 ? 'fight' : x < 0.68 ? 'event' : x < 0.86 && l >= 3 ? 'elite' : l >= 3 && x >= 0.86 ? 'rest' : l < 3 && x >= 0.86 ? 'fight' : 'event';
      if (l < LAYERS - 1) n.to = [0, 1, 2].filter(d => M[l + 1][d] && Math.abs(d - c) <= 1);
      if (l < LAYERS - 1 && !n.to.length) n.to = [0, 1, 2].filter(d => M[l + 1][d]).slice(0, 1);
    }
    /* どの場所にも、下から1本は道がつながるように */
    for (let l = 1; l < LAYERS; l++) M[l].forEach((n, c) => { if (n && !M[l - 1].some(m => m && m.to.includes(c))) { const f = [0, 1, 2].filter(d => M[l - 1][d]).sort((a, b) => Math.abs(a - c) - Math.abs(b - c))[0]; M[l - 1][f].to.push(c); M[l - 1][f].to.sort(); } });
    return M;
  }
  const nexts = S => (S.at === null ? S.map[0].map((n, c) => (n ? c : -1)).filter(c => c >= 0) : S.at[0] === LAYERS - 1 ? [9] : S.map[S.at[0]][S.at[1]].to);

  function newRun(seed, unl = 0) {
    const S = { v: 1, seed, r: seed | 0, u: 1, hp: 50, mx: 50, deck: [], rel: [], at: null, ph: 'map', b: null, rw: null, ev: null, seen: [], unl, st: { kill: 0, dmg: 0, froze: 0, turn: 0 } };
    S.deck = START.map(id => ({ id, u: S.u++ })); S.map = makeMap(S); return S;
  }
  const has = (S, r) => S.rel.includes(r);
  const pool = S => POOL.filter(k => !C[k].lk || C[k].lk <= S.unl);
  function offer(S, n, rare) {
    const L = [];
    while (L.length < n) { const x = rnd(S), r = rare ? (x < 0.45 ? 3 : 2) : x < 0.6 ? 1 : x < 0.92 ? 2 : 3; const P = pool(S).filter(k => C[k].r === r && !L.some(o => o.id === k)), Q = P.length ? P : pool(S).filter(k => !L.some(o => o.id === k)); L.push({ id: pick(S, Q), up: !rare && rnd(S) < 0.04 + 0.02 * (S.at ? S.at[0] : 0) ? 1 : 0 }); }
    return L;
  }
  const offerRel = (S, n) => shuf(S, Object.keys(R).filter(r => !has(S, r))).slice(0, n);

  /* ---------- 戦い ---------- */
  const zone = T => (T <= -10 ? 3 : T <= -7 ? 2 : T <= -4 ? 1 : T >= 3 ? -1 : 0);
  const iceB = T => [0, 2, 4, 6][Math.max(0, zone(T))];
  const coldDmg = S => Math.max(0, [0, 0, 2, 5][Math.max(0, zone(S.b.T))] - (has(S, 'coat') ? 2 : 0));
  function startFight(S, kinds, l, E) {
    const f = 1 + l * 0.035;
    S.b = {
      T: has(S, 'thermo') ? -3 : 0, turn: 0, en: 3, blk: 0, later: 0, keep: 0, used: 0, hit: 0,
      hand: [], disc: [], ex: [], draw: shuf(S, S.deck.map(c => ({ ...c }))),
      es: kinds.map((k, i) => { const h = K[k].hp, mx = Math.round((h[0] + Math.floor(rnd(S) * (h[1] - h[0] + 1))) * (k === 'nushi' ? 1 : kinds.length > 2 ? f * 0.8 : f)); return { k, hp: mx, mx, blk: 0, frost: 0, th: K[k].th, ice: 0, snow: 0, str: l >= 5 && k !== 'nushi' && kinds.length === 1 ? 2 : 0, weak: 0, st: 0, of: i * 2 + Math.floor(rnd(S) * 3), it: null }; }),
    };
    S.ph = 'battle'; E.push({ t: 'fight' }); startTurn(S, E);
  }
  const live = B => B.es.filter(e => e.hp > 0);
  function drawN(S, n, E) {
    const B = S.b;
    for (let i = 0; i < n && B.hand.length < HAND; i++) {
      if (!B.draw.length) { if (!B.disc.length) break; B.draw = shuf(S, B.disc); B.disc = []; E.push({ t: 'shuffle' }); }
      const c = B.draw.pop(); B.hand.push(c); E.push({ t: 'draw', u: c.u });
    }
  }
  function setT(S, d, E) { const B = S.b, o = B.T; B.T = Math.max(TMIN, Math.min(TMAX, B.T + d)); if (B.T !== o) E.push({ t: 'temp', from: o, to: B.T }); }
  function startTurn(S, E) {
    const B = S.b; B.turn++; S.st.turn++; B.en = 3; B.used = 0; B.blk = B.later; if (B.later) E.push({ t: 'blk', n: B.later }); B.later = 0;
    if (B.turn > 1) setT(S, B.T < 0 ? 1 : B.T > 0 ? -1 : 0, E);
    for (const e of live(B)) { if (e.k === 'nushi' && !e.ph2 && e.hp <= e.mx / 2) { e.ph2 = 1; e.st = 0; E.push({ t: 'phase', i: B.es.indexOf(e) }); } e.it = K[e.k].ai(e); }
    if (B.keep) for (const e of live(B)) { e.snow += B.keep; E.push({ t: 'snow', i: B.es.indexOf(e), n: B.keep }); }
    E.push({ t: 'turn', n: B.turn }); drawN(S, 5 + (B.turn === 1 && has(S, 'goggle') ? 2 : 0), E);
  }
  const atkOf = e => (e.it && e.it.a ? Math.max(0, Math.floor((e.it.a + e.str) * (e.weak ? 0.75 : 1))) : 0);
  function hurt(S, e, n, E, pierce) { // 敵へのダメージ
    const B = S.b, i = B.es.indexOf(e); if (e.hp <= 0) return; let d = n; if (!pierce) { const g = Math.min(e.blk, d); e.blk -= g; d -= g; if (g) E.push({ t: 'guard', i, n: g }); }
    e.hp = Math.max(0, e.hp - d); S.st.dmg += d; if (d || !n) E.push({ t: 'hit', i, n: d, snow: pierce ? 1 : 0 }); if (!e.hp) { S.st.kill++; E.push({ t: 'die', i }); }
  }
  function harm(S, n, E, cold) { const B = S.b; let d = n; if (!cold) { const g = Math.min(B.blk, d); B.blk -= g; d -= g; if (g) E.push({ t: 'pguard', n: g }); } S.hp = Math.max(0, S.hp - d); if (d) E.push({ t: 'phit', n: d, cold: cold ? 1 : 0 }); return d; }
  function frost(S, e, n, E) { if (e.hp <= 0) return; const i = S.b.es.indexOf(e); e.frost += n + (has(S, 'kessho') ? 1 : 0); E.push({ t: 'frost', i, n }); if (!e.ice && e.frost >= e.th) { e.ice = 1; e.frost = 0; e.th += 3; S.st.froze++; E.push({ t: 'freeze', i }); } }
  /* 数の計算（カードの文と、実際の効果の両方で使う） */
  function val(S, d, op, n) {
    const B = S.b; if (!B) return n;
    if (d.t === 'i' && /^(dmg|blk|crack|admg)$/.test(op)) n += iceB(B.T);
    if (d.t === 'f' && /^(dmg|admg)$/.test(op)) n += (B.T >= 3 ? 3 : 0) + (has(S, 'hiuchi') ? 3 : 0);
    if (d.t === 'f' && op === 'steam') n = n * Math.max(0, -B.T) + (has(S, 'hiuchi') ? 3 : 0);
    if (op === 'chain') n *= B.used + 1;
    if (op === 'blksnow') n += live(B).reduce((a, e) => a + e.snow, 0);
    return n;
  }
  const canPlay = (S, c) => S.ph === 'battle' && card(c).r !== 9 && card(c).c <= S.b.en;
  function play(S, u, i, E) {
    const B = S.b, h = B.hand.findIndex(c => c.u === u), c = B.hand[h]; if (!c || !canPlay(S, c)) return null;
    const d = card(c); let e = null; if (d.g) { e = B.es[i]; if (!e || e.hp <= 0) return null; }
    B.en -= d.c; B.hand.splice(h, 1); E.push({ t: 'play', u, id: c.id, i: d.g ? i : -1 });
    const first = () => { if (B.hit++ || !has(S, 'pick')) return 0; return 8; };
    for (const [op, n0, m] of d.fx) {
      const n = val(S, d, op, n0);
      if (op === 'dmg') { const p = first(); for (let k = 0; k < (m || 1); k++) hurt(S, e, n + (k ? 0 : p), E); }
      else if (op === 'crack') { const p = first(); hurt(S, e, (n + p) * (e.ice ? 2 : 1), E); }
      else if (op === 'steam' || op === 'chain') hurt(S, e, n + first(), E);
      else if (op === 'admg') { const p = first(); for (const q of live(B)) hurt(S, q, n + p, E); }
      else if (op === 'slide') { const s = e.snow; e.snow = 0; hurt(S, e, s * n + first(), E); }
      else if (op === 'blk' || op === 'blksnow') { B.blk += n; E.push({ t: 'blk', n }); }
      else if (op === 'later') B.later += n;
      else if (op === 'frost') frost(S, e, n, E);
      else if (op === 'afrost') for (const q of live(B)) frost(S, q, n, E);
      else if (op === 'snow') { if (e.hp > 0) { e.snow += n; E.push({ t: 'snow', i, n }); } }
      else if (op === 'asnow') for (const q of live(B)) { q.snow += n; E.push({ t: 'snow', i: B.es.indexOf(q), n }); }
      else if (op === 'melt') for (const q of live(B)) q.snow = 0;
      else if (op === 'keep') B.keep += n;
      else if (op === 'weak') { if (e.hp > 0) { e.weak += n; E.push({ t: 'weak', i, n }); } }
      else if (op === 'draw') drawN(S, n, E);
      else if (op === 'en') { B.en += n; E.push({ t: 'en', n }); }
      else if (op === 'heal') { const o = S.hp; S.hp = Math.min(S.mx, S.hp + n); E.push({ t: 'heal', n: S.hp - o }); }
    }
    if (d.fx[0]?.[0] === 'steam') setT(S, -B.T, E); else setT(S, d.d, E);
    if (++B.used === 4 && has(S, 'muffler')) { B.blk += 6; E.push({ t: 'blk', n: 6 }); }
    (d.x ? B.ex : B.disc).push(c); if (!live(B).length) win(S, E); return E;
  }
  function endTurn(S, E) {
    const B = S.b; E.push({ t: 'end' });
    const cd = coldDmg(S); if (cd) { harm(S, cd, E, true); if (!S.hp) return lose(S, E); }
    B.disc.push(...B.hand.filter(c => c.id !== 'kajikami')); B.hand = []; // かじかみは番の終わりに消える
    for (const e of B.es) {
      if (e.hp <= 0) continue; const i = B.es.indexOf(e); e.blk = 0;
      if (e.snow) { hurt(S, e, e.snow, E, true); if (B.T > -4) e.snow = Math.max(0, e.snow - 2); if (e.hp <= 0) continue; }
      if (e.ice) { e.ice = 0; E.push({ t: 'thaw', i }); continue; } // こおっている間は動けない（次の動きはそのまま）
      const a = e.it, w = atkOf(e); E.push({ t: 'act', i, n: a.n, a: a.a ? 1 : 0 });
      if (a.a) for (let k = 0; k < (a.x || 1); k++) { harm(S, w, E); if (!S.hp) return lose(S, E); }
      if (a.b) { e.blk += a.b; E.push({ t: 'eblk', i, n: a.b }); } if (a.s) { e.str += a.s; E.push({ t: 'str', i, n: a.s }); }
      if (a.c) setT(S, a.c, E); if (a.j) { for (let k = 0; k < a.j; k++) B.draw.splice(Math.floor(rnd(S) * (B.draw.length + 1)), 0, { id: 'kajikami', u: S.u++ }); E.push({ t: 'junk', i, n: a.j }); }
      if (e.weak) e.weak--; e.st++;
    }
    if (!live(B).length) return win(S, E); startTurn(S, E); return E;
  }
  function win(S, E) {
    const l = S.at[0], k = S.node; S.b = null; if (has(S, 'yutanpo')) S.hp = Math.min(S.mx, S.hp + 5); E.push({ t: 'win' });
    if (k === 'boss') { S.ph = 'end'; S.res = 'win'; return E; }
    S.ph = 'reward'; S.rw = { cards: offer(S, 3), rel: k === 'elite' ? offerRel(S, 2) : [], l }; return E;
  }
  function lose(S, E) { S.ph = 'end'; S.res = 'lose'; S.by = live(S.b).map(e => e.k); E.push({ t: 'lose' }); return E; }

  /* ---------- 手 ---------- */
  function go(S, c, E) {
    const l = S.at === null ? 0 : S.at[0] + 1; if (!nexts(S).includes(c)) return null; S.at = [l, c]; const k = (S.node = l >= LAYERS ? 'boss' : S.map[l][c].k);
    if (k === 'fight') { let f; do f = pick(S, FOE(l)); while (S.last === f.join() && rnd(S) < 0.8); S.last = f.join(); startFight(S, f, l, E); }
    else if (k === 'elite') startFight(S, ['giant'], l - 3, E); else if (k === 'boss') startFight(S, ['nushi'], l, E);
    else if (k === 'rest') S.ph = 'rest'; else if (k === 'relic') { S.ph = 'reward'; S.rw = { cards: [], rel: offerRel(S, 3), l }; }
    else { const L = Object.keys(EV).filter(e => !S.seen.includes(e)); S.ev = pick(S, L.length ? L : Object.keys(EV)); S.seen.push(S.ev); S.ph = 'event'; }
    return E;
  }
  const back = S => { S.ph = 'map'; S.rw = null; S.ev = null; S.ch = null; };
  const heal = (S, n) => (S.hp = Math.max(1, Math.min(S.mx, S.hp + n)));
  const chOK = (S, c) => (S.ch === 'up' ? !c.up : true);
  function act(S, a) {
    const E = [];
    if (S.ph === 'map') return a.k === 'go' ? go(S, a.c, E) : null;
    if (S.ph === 'battle') return a.k === 'play' ? play(S, a.u, a.i, E) : a.k === 'end' ? endTurn(S, E) : null;
    if (S.ph === 'reward') {
      const w = S.rw;
      if (a.k === 'card' && w.cards[a.i]) { S.deck.push({ ...w.cards[a.i], u: S.u++ }); w.cards = []; E.push({ t: 'got' }); }
      else if (a.k === 'rel' && w.rel.includes(a.r)) { S.rel.push(a.r); w.rel = []; E.push({ t: 'gotrel' }); }
      else if (a.k === 'skip') { if (w.rel.length) w.rel = []; else w.cards = []; } else return null;
      if (!w.cards.length && !w.rel.length) back(S); return E;
    }
    if (S.ph === 'rest') { if (a.k === 'heal') { heal(S, Math.round(S.mx * 0.3)); back(S); } else if (a.k === 'up' && S.deck.some(c => !c.up)) { S.ph = 'choose'; S.ch = 'up'; S.bk = 'rest'; } else return null; return E; }
    if (S.ph === 'event') {
      const o = EV[S.ev].op[a.i]; if (a.k !== 'opt' || !o) return null; if (o.hp) heal(S, o.hp); if (o.mx) { S.mx += o.mx; S.hp += o.mx; }
      if (o.k === 'relic' || o.k === 'rare') { const rel = o.k === 'relic' ? offerRel(S, 1) : []; S.ev = null; S.ph = 'reward'; S.rw = { cards: o.k === 'rare' ? offer(S, 3, true) : [], rel }; if (!S.rw.cards.length && !rel.length) back(S); }
      else if (o.k) { S.ph = 'choose'; S.ch = o.k; S.bk = 'event'; } else back(S); return E;
    }
    if (S.ph === 'choose') {
      if (a.k === 'cancel') { S.ph = S.bk; S.ch = null; return E; } const c = S.deck.find(c => c.u === a.u); if (a.k !== 'pick' || !c || !chOK(S, c)) return null;
      if (S.ch === 'up') c.up = 1; else if (S.ch === 'cut') S.deck.splice(S.deck.indexOf(c), 1); else { const n = offer(S, 1)[0]; c.id = n.id; c.up = 1; E.push({ t: 'swap', id: n.id }); } back(S); return E;
    }
    return null;
  }

  /* ---------- 文 ---------- */
  const TX = {
    dmg: (n, m) => `${n}ダメージ${m > 1 ? `を${m}回` : ''}`, admg: n => `敵ぜんぶに${n}ダメージ`, crack: n => `${n}ダメージ。こおっている敵には2倍`, steam: (n, m, r) => `いまの寒さ1度につき${r}ダメージ（${n}）。0度にもどる`, chain: (n, m, r) => `この番に使った枚数×${r}ダメージ（${n}）`, slide: n => `積雪をぜんぶ消して、その${n}倍のダメージ`,
    blk: n => `守り${n}`, blksnow: (n, m, r) => `守り${r}＋敵の積雪の合計（${n}）`, later: n => `次の番のはじめにも守り${n}`, frost: n => `霜${n}`, afrost: n => `敵ぜんぶに霜${n}`, snow: n => `積雪${n}`, asnow: n => `敵ぜんぶに積雪${n}`, melt: () => '敵の積雪が消える', keep: n => `この戦いの間、番のはじめに敵ぜんぶに積雪${n}`, weak: n => `${n}ターンの間、敵の攻撃が25%下がる`, draw: n => `${n}枚引く`, en: n => `気力+${n}`, heal: n => `体力が${n}回復`,
  };
  /* カードの文：[文, いつもより数がふえているか] の一覧 */
  function text(S, c) { const d = card(c); if (d.r === 9) return [['使えない。番の終わりに消える', false]]; const L = d.fx.map(([op, n, m]) => { const v = S ? val(S, d, op, n) : n, sp = /^(steam|chain|blksnow)$/.test(op); return [S || !sp ? TX[op](v, m, n) : TX[op]('', m, n).replace('（）', ''), !sp && v > n]; }); if (d.x) L.push(['1つの戦いで1回だけ', false]); return L; }
  /* この手を使ったらどうなるか（画面の予告と、自動プレイで使う） */
  const clone = S => { const b = S.b; return { ...S, deck: S.deck, rel: S.rel, st: { ...S.st }, b: b && { ...b, hand: b.hand.slice(), disc: b.disc.slice(), ex: b.ex.slice(), draw: b.draw.slice(), es: b.es.map(e => ({ ...e })) } }; };
  const incoming = S => S.b.es.reduce((a, e) => a + (e.hp > 0 && !e.ice ? atkOf(e) * (e.it?.a ? e.it.x || 1 : 0) : 0), 0);
  /* 保存してあった途中の冒険が、いまの版でそのまま使えるか */
  const okRun = S => !!S && S.v === 1 && Array.isArray(S.deck) && S.deck.every(c => C[c.id]) && Array.isArray(S.rel) && S.rel.every(r => R[r]) && (!S.b || S.b.es.every(e => K[e.k])) && Array.isArray(S.map) && Number.isFinite(S.hp);
  return { C, R, K, EV, TYPE, TMIN, TMAX, LAYERS, POOL, LOCKED, START, card, newRun, nexts, act, zone, iceB, coldDmg, val, text, clone, incoming, atkOf, canPlay, chOK, okRun };
})();
