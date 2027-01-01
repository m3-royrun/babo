/* バボカ!!BREAK 対戦シミュレーター — 08-engine.js
 * ゲームエンジン：プレイヤー・ターン進行・登場・ジャッジ・ロスト・一手戻す
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* ========== ゲームエンジン ========== */
let G = null,
  uidc = 0;
const mkInst = c => ({ u: ++uidc, c, m: {}, fx: {} });
const topOf = a => a[a.length - 1];
function pv(i, k) {
  if (!i) return null;
  const b = i.fx[k] != null ? i.fx[k] : i.c[k];
  if (b == null) return null;
  return b + (i.m[k] || 0);
}
const isChar = i => i.c.type === 'char';
function newPlayer(name, deck, cpu) {
  const cards = [];
  for (const [id, n] of Object.entries(deck.cards)) {
    const c = card(id);
    if (c) for (let k = 0; k < n; k++) cards.push(mkInst(JSON.parse(JSON.stringify(c))));
  }
  return {
    name,
    cpu,
    deckName: deck.name,
    deckCards: { ...deck.cards },
    deckRoles: deck.roles ? JSON.parse(JSON.stringify(deck.roles)) : null,
    deckKey: deck.key || null,
    deck: shuffle(cards),
    hand: [],
    drop: [],
    set: [],
    ev: [],
    court: { serve: [], center: [], sides: [], receive: [], toss: [], attack: [] },
    taken: 0,
    pend: newPend(),
  };
}
function draw(p, n = 1) {
  let k = 0;
  for (; k < n && p.deck.length; k++) p.hand.push(p.deck.pop());
  if (k) onHandAdd(p, true);
  handSoon();
  return k;
}
const cp = () => G.p[G.turn];
/* スキルの条件に当てはまった理由（「相手のサーブが1点のため」）。次のログの「名前：」のあとに付けて、使ったら消す */
let LOG_WHY = '';
function log(t, s) {
  if (LOG_WHY && !s) {
    const why = LOG_WHY;
    LOG_WHY = '';
    t = t.replace(/^(?:[^：]{1,24}：)?/, m => m + why + '、');
  }
  const c = SIM ? null : cnLinks(t);
  G.log.push(c ? { t, s: !!s, c } : { t, s: !!s });
  handSoon();
}
function allCourt(p) {
  const c = p.court;
  return [...c.serve, ...c.center, ...c.sides, ...c.receive, ...c.toss, ...c.attack];
}
function clearMods() {
  for (const p of G.p)
    for (const i of allCourt(p)) {
      resetMods(i);
      i.noMinus = false;
      i.bySkill = false;
      i.tsCap = undefined;
      restoreAlias(i);
    }
}
function dropSides(p) {
  if (p.court.sides.length) {
    p.drop.push(...p.court.sides);
    p.court.sides = [];
  }
}
function findU(u) {
  for (const p of G.p)
    for (const z of [p.hand, p.drop, p.ev, p.deck, ...Object.values(p.court)]) {
      const i = z.find(x => x.u === u);
      if (i) return i;
    }
  return null;
}

function startGame(d0, d1, mode, names = []) {
  uidc = 0;
  HIST = [];
  const M = modeOf(mode);
  G = {
    mode,
    p: [0, 1].map(k => newPlayer(names[k] || M.names[k], k ? d1 : d0, M.cpu[k])),
    log: [],
    setNo: 1,
    turn: 0,
    server: 0,
    inc: null,
    cur: {},
    phase: 'setup',
    wait: null,
    over: null,
    sel: [],
    hide: false,
    peek: false,
    pause: false,
    fast: false,
    mq: [],
  };
  // サーブ権は手札を見る前に決める（決まってから6枚引く）
  const r = Math.random() < 0.5 ? 0 : 1;
  log('— 試合開始 —', 1);
  log(`無作為に ${G.p[r].name} が選ばれました。サーブ権を取るか選びます。`);
  ask(r, 'servechoice');
}
const NEXTA = { draw: 'receive', receive: 'toss', toss: 'attack' };
function hasOpts(p) {
  if (G.phase === 'attack' || G.phase === 'serve') return true;
  /* ブロックは、使えるカードがなくても自動で進めない：足りていても、置いたあとに「ロスト」を選べるように（CPU・先読みの中はそのまま進む） */
  if (G.phase === 'block' && !p.cpu && !SIM) return true;
  return p.hand.some(i => evPlayable(p, i)) || handSkills(p).length > 0;
}
let cpuT = null,
  cpuAt = 0; /* 次に CPU が動く時刻（演出をタップで飛ばした時に、早めてよいか見る） */
const cpuDelay = () => Math.max(G && G.fast ? 180 : 700 * OPT.sp, fxLeft()); // 演出（14b-fx.js）が終わってから。fast は自己テスト用
function schedCpu(ms = cpuDelay()) {
  clearTimeout(cpuT);
  cpuT = setTimeout(cpuStep, ms);
  if (!SIM) cpuAt = Date.now() + ms;
}
function ask(who, kind, x = {}) {
  CUR_SELF = null;
  if (kind === 'free' && !G.over && !G.busy && !hasOpts(G.p[who])) {
    G.wait = { who, kind, ...x };
    return passFree();
  }
  G.wait = { who, kind, ...x };
  G.sel = [];
  /* 2人対面：操作する人が変わる時は「画面切り替え」を挟む */
  if (isDuo() && !G.over && who !== G.holder) G.switchTo = who;
  if (view === 'game') renderGame();
  if (G.tut) return Tutor.asked(); // チュートリアル（user/92-tutor.js）
  if (G.p[who].cpu) schedCpu();
}
function freeNext() {
  G.busy = false;
  ask(G.turn, 'free');
}

function startSet() {
  G.turn = G.server;
  G.inc = null;
  G.turnNo = 0;
  log(`— 第${G.setNo}セット開始（サーブ：${G.p[G.server].name}）—`, 1);
  playFx('set', { ix: G.server, n: G.setNo });
  beginTurn(true);
}
function beginTurn(serve) {
  const p = cp();
  G.turnNo = (G.turnNo || 0) + 1;
  G.log.push({
    h: 1,
    p: G.turn,
    t: `第${G.setNo}セット ${G.turnNo}ターン目 ${p.name}${serve ? '（サーブ）' : G.inc ? `（オフェンス ${G.inc.off} を受ける）` : ''}`,
  });
  G.cur = {
    offAdd: 0,
    defAdd: 0,
    feint: null,
    used: {},
    t1: {},
    buff: [],
    selfNull: [],
    opp: p.pend || newPend(),
    doshats: [],
    apass: 0,
    blockout: null,
  };
  p.pend = newPend();
  if (serve) {
    G.phase = 'serve';
    ask(G.turn, 'appear', { area: 'serve' });
  } else {
    G.phase = 'start';
    ask(G.turn, 'choose');
  }
  if (SIM) simTurn(); // 先読み中なら、決めたターン数で見きわめる
}

function validAppear(area, list) {
  const p = cp();
  if (!list.length) return 'カードを選んでください';
  if (list.some(i => !isChar(i))) return 'キャラカードのみ登場できます';
  const ban = ((G.cur.opp && G.cur.opp.ban) || []).find(
    b => b.role === area && list.some(i => fMatch(i.c, b.f)),
  );
  if (ban) return `相手のスキルで${ban.f.trim()}${PH[ban.role]}キャラは登場できません`;
  const sb = (G.cur.selfBan || []).find(b => b.role === area && list.some(i => fMatch(i.c, b.f)));
  if (sb) return `このターンは${sb.f}を${PH[sb.role]}エリアに登場させられません`;
  if (area === 'block') {
    if (G.inc && G.inc.noBlock) return 'このターンはブロックキャラを登場させられません';
    const bm = G.cur.opp && G.cur.opp.blockMax != null ? G.cur.opp.blockMax : 3;
    if (list.length > bm) return `ブロックは${bm}枚まで`;
    if (list.some(i => pv(i, 'bl') == null)) return 'ブロックが「－」のカードは登場できません';
    if (!namesFit(list)) return '同じカード名は一緒に出せません';
    return '';
  }
  if (list.length !== 1) return '1枚だけ選んでください';
  const i = list[0];
  /* ペアカードは、出せる名前が1つでもあればよい */
  const names = aliasNames(i.c) || [i.c.name];
  const clash = names.map(n => nameClash(p, area, n)).find(Boolean);
  if (names.every(n => nameClash(p, area, n))) return clash;
  if (area === 'serve' && pv(i, 'sv') == null) return 'サーブが「－」です';
  if (area === 'receive' && pv(i, 'rc') == null) return 'レシーブが「－」です';
  if (area === 'toss' && pv(i, 'ts') == null) return 'トスが「－」です';
  if (area === 'attack' && pv(i, 'at') == null) return 'アタックが「－」です';
  return '';
}
function canAppear(area) {
  return cp().hand.some(i => !validAppear(area, [i]));
}

async function doAppear(list) {
  const p = cp(),
    area = G.wait.area;
  G.busy = true;
  for (const i of list)
    await chooseAlias(
      G.turn,
      i,
      area,
      list.filter(x => x !== i),
    );
  for (const i of list) p.hand.splice(p.hand.indexOf(i), 1);
  if (area === 'block') {
    p.court.center.push(list[0]);
    p.court.sides.push(...list.slice(1));
    /* 相手の「サイドブロッカーが登場した時、一度だけそのキャラをドロップ」 */
    if (list.length > 1 && G.cur.opp && G.cur.opp.dropSideOnce) {
      G.cur.opp.dropSideOnce = false;
      moveTo([list[1]], p.drop);
      log(`${p.name}：相手のスキルで、サイドブロッカーの${cn(list[1].c)}をドロップ`);
    }
    log(`${p.name}：ブロック登場 ${list.map((i, n) => cn(i.c) + (n ? '' : '（センター）')).join('、')}`);
  } else {
    const i = list[0];
    p.court[area].push(i);
    if (G.wait) G.wait.in = true; // もう出た（帯のオフェンスに数えてよい：14-render.js の netHTML）
    log(`${p.name}：${PH[area]}キャラ ${cn(i.c)} が登場`);
  }
  if (area === 'block' && G.inc && G.inc.blockout != null) {
    const bo = G.inc.blockout;
    if (list.some(i => i.c.bl != null && i.c.bl <= bo)) {
      log(`ブロックアウト${bo}：元々のブロック${bo}以下のブロックキャラが登場`);
      G.busy = false;
      return lost('ブロックアウト');
    }
  }
  if (area === 'toss') {
    const n = G.cur.apass || 0;
    if (n) {
      addP(list[0], 'ts', n, 'Aパス');
      log(`Aパス${n}：トスポイント＋${n}`);
    }
  }
  G.phase = area;
  for (const i of list) applyAppearMods(G.turn, i, area);
  renderGame();
  playFx('in', { ix: G.turn, area: area === 'block' ? 'center' : area });
  if (await runAppear(list, area)) return;
  freeNext();
}

function curDef() {
  const p = cp();
  if (G.phase === 'block')
    return (
      [topOf(p.court.center), ...p.court.sides]
        .filter(Boolean)
        .reduce(
          (s, i) => s + (G.cur.opp.centerZero && i === topOf(p.court.center) ? 0 : pv(i, 'bl') || 0),
          0,
        ) + G.cur.defAdd
    );
  if (G.phase === 'receive') return (pv(topOf(p.court.receive), 'rc') || 0) + G.cur.defAdd;
  return null;
}
function curOff() {
  const p = cp();
  if (G.phase === 'serve') return (pv(topOf(p.court.serve), 'sv') || 0) + G.cur.offAdd;
  if (G.phase === 'attack')
    return (pv(topOf(p.court.toss), 'ts') || 0) + (pv(topOf(p.court.attack), 'at') || 0) + G.cur.offAdd;
  if (G.phase === 'block') return G.cur.offAdd;
  return null;
}

/* ブロック・レシーブが成功するか（相手の「ディフェンスがN以下ならブロックに失敗」も見る） */
function defOk(d, off) {
  if (d < off) return false;
  if (G.phase === 'block' && G.cur.opp && G.cur.opp.blockFail != null && d <= G.cur.opp.blockFail) return false;
  return true;
}
const judgeFx = (area, d, off) => playFx('judge', { ix: G.turn, area, src: { serve: 'serve', block: 'center' }[G.inc?.src] || 'attack', n: d, m: off, ok: defOk(d, off) });
function passFree() {
  const p = cp(),
    ph = G.phase;
  if (ph === 'serve') {
    const o = curOff();
    log(`${p.name}：サーブ ${offFormula(p, 'serve', o)}（サーブはブロックできません）`);
    playFx('shot', { ix: G.turn, area: 'serve', n: o });
    return endTurn(o, { noBlock: true, src: 'serve' });
  }
  if (ph === 'block') {
    const d = curDef(),
      off = G.inc ? G.inc.off : 0;
    log(`ジャッジ：ブロック ${d} vs オフェンス ${off}`);
    judgeFx('center', d, off);
    if (!p.cpu)
      toast(
        `ブロック ${d} vs ${off}：${defOk(d, off) ? '成功！' : d < off ? '失敗…' : `失敗…（相手のスキルでディフェンス${G.cur.opp.blockFail}以下は失敗）`}`,
      );
    if (d < off) return lost('ブロック失敗');
    if (G.cur.opp.blockFail != null && d <= G.cur.opp.blockFail) {
      log(`相手のスキル：ディフェンス${G.cur.opp.blockFail}以下なのでブロック失敗`);
      return lost('ブロック失敗');
    }
    log('ブロック成功！');
    const o = curOff(),
      ds = G.cur.opp.noDoshat ? [] : G.cur.doshats || [];
    dropSides(p);
    const best = ds.reduce((a, d) => (!a || d.n > a.n ? d : a), null);
    /* ドシャットが複数あれば、使う人がどれを使うか選ぶ（CPUは一番大きいもの） */
    if (ds.length > 1 && !p.cpu) {
      G.busy = true;
      return pick(
        G.turn,
        'ドシャット：どれを使いますか？',
        ds.map(d => ({ val: d, label: `ドシャット(${d.n})${d.src ? '：' + d.src : ''}`, score: d.n })),
        1,
        1,
        { cpuVal: best },
      ).then(r => {
        G.busy = false;
        blockReturn(o, r[0] || best);
      });
    }
    return blockReturn(o, best);
  }
  if (ph === 'draw') {
    G.phase = 'receive';
    return ask(G.turn, 'appear', { area: 'receive' });
  }
  if (ph === 'receive') {
    const d = curDef(),
      off = G.inc ? G.inc.off : 0;
    log(`ジャッジ：レシーブ ${d} vs オフェンス ${off}`);
    judgeFx('receive', d, off);
    if (!p.cpu) toast(`レシーブ ${d} vs ${off}：${d < off ? '失敗…' : '成功！'}`);
    if (d < off) return lost('レシーブ失敗');
    log('レシーブ成功！');
    G.phase = 'toss';
    return ask(G.turn, 'appear', { area: 'toss' });
  }
  if (ph === 'toss') {
    G.phase = 'attack';
    return ask(G.turn, 'appear', { area: 'attack' });
  }
  if (ph === 'attack') {
    let o = curOff();
    const x = {};
    if (G.cur.feint != null) {
      o = G.cur.feint;
      x.noBlock = true;
      x.via = 'フェイント';
      log(`フェイント：オフェンス ${o}、相手は次のターンブロック不可`);
    }
    if (G.cur.blockout != null) x.blockout = G.cur.blockout;
    log(`${p.name}：アタック ${G.cur.feint != null ? 'オフェンスポイント' + o : offFormula(p, 'attack', o)}`);
    x.src = 'attack';
    playFx('shot', { ix: G.turn, area: 'attack', n: o, id: topOf(p.court.attack)?.c.id });
    return endTurn(o, x);
  }
}
/* 確定したオフェンスポイントの計算式（「オフェンスポイント8（トス及川1 + 及川スキル+1 + 俺も思った☆+1×2 + アタック岩泉2 + 岩泉スキル+2）」） */
function offFormula(p, ph, o) {
  const parts = [];
  const sgn = n => (n >= 0 ? '+' : '') + n;
  const one = (i, k, label) => {
    if (!i) return;
    const fs = i.fxs && i.fxs[k];
    parts.push(`${label}${cn(i.c, shortName(i.c.name))}${i.fx[k] != null ? i.fx[k] + (fs ? `（${fs}で${i.fx[k]}に）` : '') : i.c[k] ?? 0}`);
    /* 同じスキルで同じだけ上がったものは「×回数」にまとめる */
    const g = [];
    for (const x of (i.ml || []).filter(x => x.k === k)) {
      const y = g.find(y => y.src === x.src && y.n === x.n);
      if (y) y.c++;
      else g.push({ src: x.src, n: x.n, c: 1 });
    }
    for (const y of g) parts.push(`${y.src || 'スキル'}${sgn(y.n)}${y.c > 1 ? '×' + y.c : ''}`);
  };
  if (ph === 'serve') one(topOf(p.court.serve), 'sv', 'サーブ');
  else {
    one(topOf(p.court.toss), 'ts', 'トス');
    one(topOf(p.court.attack), 'at', 'アタック');
  }
  if (G.cur.offAdd) parts.push('手動' + sgn(G.cur.offAdd));
  return `オフェンスポイント${o}${parts.length ? `（${parts.join(' + ')}）` : ''}`;
}
/* ブロック成功：ドシャットがあればそのオフェンスで返す（返したボールは相手はブロックできない） */
function blockReturn(o, d) {
  if (d) {
    o = d.n;
    log(`ドシャット${d.src ? '（' + d.src + '）' : ''}：ブロックのオフェンスが ${o} に`);
    playFx('shot', { ix: G.turn, area: 'center', n: o });
  }
  log('ブロックで返したボールは、相手はブロックできません');
  return endTurn(o, { noBlock: true, src: 'block', via: d ? 'ドシャット' : null });
}
function endTurn(o, x) {
  const lock = !!G.cur.offLock;
  clearMods();
  /* src：受けるボールがどこから来たか（serve：サーブ／attack：アタック（ツーアタック・フェイントも）／block：ブロックで返したボール）。
     「相手のサーブの〜」はサーブを受けるターンだけ、「相手のアタックの〜」はサーブを受けるターンでは使わない。
     via：特別な返し方（フェイント・ツーアタック・ドシャット）。画面の「〇〇が受ける」の横に出すだけ */
  G.inc = { off: o, noBlock: !!x.noBlock, blockout: x.blockout ?? null, lock, src: x.src || null, via: x.via || null };
  G.turn ^= 1;
  beginTurn(false);
}

function choose(k) {
  const p = cp();
  if (k === 'block') {
    log(`${p.name}：ブロックを選択`);
    G.phase = 'block';
    ask(G.turn, 'appear', { area: 'block' });
  } else {
    log(`${p.name}：レシーブを選択`);
    G.phase = 'draw';
    if (G.cur.opp.noDrawHand) log('相手のスキルでドローフェイズにカードを手札に加えられません');
    else if (draw(p, 1)) log(`${p.name}：レシーブドロー`);
    ask(G.turn, 'free');
  }
}

async function lostToGuts(wi, lg) {
  const W = G.p[wi],
    list = W.hand.filter(i => fMatch(i.c, lg.f)),
    areas = ALLA.filter(a => topOf(W.court[a]));
  if (!list.length || !areas.length) return;
  const got = await pickCards(null, wi, 'ガッツにするカード（しないなら選ばない）', list, 0, lg.n, 'worst');
  const ca = curArea();
  for (const i of got) {
    const r = await pick(
      wi,
      `${i.c.name}をどのエリアのガッツにする？`,
      areas.map(a => ({ val: a, label: AN[a] + 'エリア', cur: a === ca, score: W.court[a].length })),
      1,
      1,
    );
    const a = r[0] || areas[0];
    pull(i);
    W.court[a].unshift(i);
    log(`${W.name}：相手がロストしたので、${cn(i.c)}を${AN[a]}エリアのガッツにする`);
  }
}
async function lostSalvage(wi, x) {
  const W = G.p[wi],
    list = W.drop.filter(i => fMatch(i.c, x.f));
  if (!list.length) return;
  if (x.area && !topOf(W.court[x.area])) {
    log(`${W.name}：${AN[x.area]}エリアにキャラがいないので、ガッツにできません`);
    return;
  }
  const got = await pickCards(
    null,
    wi,
    x.hand ? 'ドロップエリアから手札に加えるカード' : `ドロップエリアから${AN[x.area]}エリアのガッツにするカード`,
    list,
    0,
    x.n,
    'best',
  );
  for (const i of got) {
    pull(i);
    if (x.hand) W.hand.push(i);
    else W.court[x.area].unshift(i);
    log(`${W.name}：相手がロストしたので、ドロップエリアの${cn(i.c)}を${x.hand ? '手札に加える' : AN[x.area] + 'エリアのガッツにする'}`);
  }
}
async function lost(reason) {
  const li = G.turn,
    L = G.p[li],
    W = G.p[li ^ 1];
  log(`${L.name} ロスト（${reason}）`, 1);
  /* 「LOST！」を見せる間（約1秒）は試合を止める（次のダイアログで隠れないように） */
  const g0 = G,
    busy0 = G.busy;
  G.busy = true;
  await lostFlash(li);
  if (G !== g0) return; // その間に一手戻した・新しい試合を始めた
  G.busy = busy0;
  dropSides(L);
  clearMods();
  W.taken++;
  if (L.set.length === 0) {
    G.over = { winner: li ^ 1 };
    G.wait = null;
    log(`${W.name} の勝利！`, 1);
    if (view === 'game') renderGame();
    return;
  }
  /* 「次の相手のターン中、相手がロストした時、自分は手札がN枚になるように引く」はインターバルの補充より先 */
  const ld = G.cur && G.cur.opp && G.cur.opp.lostDraw;
  if (ld) {
    const k = draw(W, Math.max(0, ld - W.hand.length));
    log(`${W.name}：相手がロストしたので、手札が${ld}枚になるように${k}枚引く`);
  }
  /* 「相手がロストした時、手札から〜をコートのエリア1つのガッツにする」（谷地 仁花） */
  const lg = G.cur && G.cur.opp && G.cur.opp.lostGuts;
  if (lg) await lostToGuts(li ^ 1, lg);
  /* 「相手がロストした時、ドロップエリアから〜をトスエリアのガッツにし、〜を手札に加える」（HV-P04-082） */
  for (const x of (G.cur && G.cur.opp && G.cur.opp.lostSalv) || []) await lostSalvage(li ^ 1, x);
  G.inInterval = true;
  draw(L, Math.max(0, 6 - L.hand.length));
  draw(W, Math.max(0, 6 - W.hand.length));
  G.inInterval = false;
  L.hand.push(L.set.pop());
  log(`インターバル：両者手札6枚まで補充、${L.name} はセットカード1枚を手札へ（残り${L.set.length}）`);
  G.server = li ^ 1;
  G.setNo++;
  startSet();
}

async function playEvent(i) {
  const p = cp();
  p.hand.splice(p.hand.indexOf(i), 1);
  p.ev.push(i);
  const skOk = evSkillOk(i);
  log(
    `${p.name}：イベント「${cn(i.c)}」をプレイ${skOk ? '' : '（このターンはスキルを使えないので、イベントエリアに置くだけ）'}`,
  );
  const sk = skOk ? skillsOf(i.c)[0] : null;
  if (sk && sk.turn1) G.cur.t1[i.c.name] = 1;
  if ((G.cur.opp.evNull || []).some(x => evPh(i.c).includes(x))) {
    log(`「${cn(i.c)}」のスキルは相手の効果で無効`);
    return ask(G.turn, 'free');
  }
  G.busy = true;
  renderGame();
  if (i.c.type === 'event' && rareOf(i.c)[0] === 'S' && !(await rareFx(G.turn, i.c))) return; // S・SPのイベントの演出（14b-fx.js）
  if (sk) {
    const ctx = await runSkill(G.turn, sk, i);
    if (await afterSk(ctx)) return;
    if (await resolvePend()) return;
  }
  if (await resolveEvPlay(i)) return;
  freeNext();
}
/* 手札からイベントカードがプレイされた時に発動する、コートのキャラのスキル */
async function resolveEvPlay(ev) {
  const pi = G.turn,
    p = G.p[pi];
  for (const x of courtTops(p)) {
    const sk = skillsOf(x.i.c)[0],
      tp = trigParse(sk);
    if (!tp || !tp.evPlay || (tp.phase && tp.phase !== G.phase)) continue;
    /* 本文が「サーブフェイズ中で、」から始まるスキル（宮 侑 HV-P03-039）は、そのフェイズ以外では起きない */
    const ph = normT(sk.body).match(rx`^(${RX_PH})フェイズ中で、`);
    if (ph && PHK[ph[1]] !== G.phase) continue;
    if (!fMatch(ev.c, tp.f) || !selfRoleOk(x.i, sk) || skillNull(x.i)) continue;
    if (!courtTops(p).some(t => t.i === x.i)) continue;
    log(`${p.name}：「${cn(x.i.c)}」のスキル（${sk.trigger}）`);
    const ctx = await runSkill(pi, sk, x.i);
    if (await afterSk(ctx)) return true;
    if (await resolvePend()) return true;
  }
  return false;
}

function manual(k) {
  if (onlineChild()) return Online.send({ t: 'manual', k });
  snap();
  const p = G.p[G.wait.who];
  if (k === 'off+') G.cur.offAdd++;
  if (k === 'off-') G.cur.offAdd--;
  if (k === 'def+') G.cur.defAdd++;
  if (k === 'def-') G.cur.defAdd--;
  if (k === 'inc+' && G.inc) G.inc.off++;
  if (k === 'inc-' && G.inc) G.inc.off--;
  if (k === 'draw') draw(p, 1);
  if (k === 'salv') {
    const j = p.drop.pop();
    if (j) p.hand.push(j);
  }
  log(
    `手動調整：${{ 'off+': 'オフェンス＋1', 'off-': 'オフェンス－1', 'def+': 'ディフェンス＋1', 'def-': 'ディフェンス－1', 'inc+': '受けるボール＋1', 'inc-': '受けるボール－1', draw: '1枚引く', salv: 'ドロップの一番上を手札へ' }[k]}`,
  );
  G.sel = [];
  renderGame();
}

/* 手動調整：カードを動かす（手札・ガッツ・ドロップ・イベントエリアから、ドロップ・デッキの上下・手札・各エリアへ）。
   src を渡すと、そのゾーンから選ぶところから始める（「〇〇エリアのガッツを1枚ドロップ」など） */
const MZ = {
  hand: '手札',
  drop: 'ドロップエリア',
  ev: 'イベントエリア',
  'g:serve': 'サーブエリアのガッツ',
  'g:center': 'ブロックエリアのガッツ',
  'g:receive': 'レシーブエリアのガッツ',
  'g:toss': 'トスエリアのガッツ',
  'g:attack': 'アタックエリアのガッツ',
};
function mzCards(p, z) {
  if (z === 'hand') return p.hand.slice();
  if (z === 'drop') return p.drop.slice();
  if (z === 'ev') return p.ev.slice();
  if (z.startsWith('g:')) return p.court[z.slice(2)].slice(0, -1).reverse();
  return [];
}
async function manualMove(src, dst) {
  if (onlineChild()) return Online.send({ t: 'mmove', src, dst });
  const w = G.wait;
  if (!w || G.busy || G.picking) return;
  const who = w.who,
    p = G.p[who];
  snap();
  if (!src) {
    const zs = Object.keys(MZ).filter(z => mzCards(p, z).length);
    if (!zs.length) return toast('動かせるカードがありません');
    src = (
      await pick(
        who,
        'どこのカードを動かす？',
        zs.map(z => ({ val: z, label: `${MZ[z]}（${mzCards(p, z).length}枚）` })),
        1,
        1,
      )
    )[0];
    if (!src) return;
  }
  const list = mzCards(p, src);
  if (!list.length) return toast(MZ[src] + 'にカードがありません');
  const got = await pickCards(null, who, `${MZ[src]}から動かすカード`, list, 1, list.length, 'worst');
  if (!got.length) return;
  if (!dst) {
    const D = [
      ['drop', 'ドロップエリアへ'],
      ['deckTop', 'デッキの上へ'],
      ['deckBottom', 'デッキの下へ'],
      ['hand', '手札へ'],
      ['ev', 'イベントエリアへ'],
      ...ALLA.filter(a => topOf(p.court[a])).map(a => ['g:' + a, AN[a] + 'エリアのガッツへ（キャラの下）']),
      ...ALLA.map(a => ['t:' + a, AN[a] + 'エリアの一番上へ（キャラとして置く）']),
    ].filter(([k]) => k !== src && !(src === 'drop' && k === 'drop'));
    dst = (await pick(who, `${got.map(i => i.c.name).join('、')}をどこへ？`, D.map(([k, l]) => ({ val: k, label: l })), 1, 1))[0];
    if (!dst) return;
  }
  for (const i of got) {
    pull(i);
    if (dst === 'drop') p.drop.push(i);
    else if (dst === 'deckTop') p.deck.push(i);
    else if (dst === 'deckBottom') p.deck.unshift(i);
    else if (dst === 'hand') p.hand.push(i);
    else if (dst === 'ev') p.ev.push(i);
    else if (dst.startsWith('g:')) {
      const a = p.court[dst.slice(2)];
      a.splice(Math.max(0, a.length - 1), 0, i);
    } else if (dst.startsWith('t:')) {
      resetMods(i);
      p.court[dst.slice(2)].push(i);
    }
  }
  const DN = { drop: 'ドロップエリア', deckTop: 'デッキの上', deckBottom: 'デッキの下', hand: '手札', ev: 'イベントエリア' };
  log(
    `手動調整：${MZ[src]}の${got.map(i => cn(i.c)).join('、')}を${DN[dst] || (dst.startsWith('g:') ? AN[dst.slice(2)] + 'エリアのガッツ' : AN[dst.slice(2)] + 'エリアの一番上')}へ`,
  );
  G.sel = [];
  renderGame();
}

/* 公開アクション */
const ON_NOUNDO = new Set(['servechoice', 'mulligan']);
let HIST = [],
  actDepth = 0;
function snap() {
  if (!G || G.over || G.busy || G.picking || G.tut) return;
  /* オンライン対戦：はじめの手札の引き直しが終わるまでは戻せない（戻すと、ちがう手札を引けてしまうため） */
  if (G.online && (!G.wait || ON_NOUNDO.has(G.wait.kind))) return void (HIST = []);
  try {
    HIST.push(structuredClone({ ...G, wait: G.wait && { ...G.wait } }));
    if (HIST.length > 40) HIST.shift();
  } catch (e) {}
}
function canUndo() {
  if (G && G.tut) return false;
  if (G && G.online) return Online.canUndo();
  return HIST.length > 0 && G && !G.busy && !G.picking;
}
function undo() {
  if (!canUndo()) return;
  if (G.online) return Online.undo();
  const prev = HIST.pop();
  G = prev;
  G.sel = [];
  G.busy = false;
  G.picking = false;
  G.log.push({ t: '— 一手戻しました —', s: false });
  toast('一手戻しました');
  renderGame();
  if (G.wait && G.p[G.wait.who].cpu) schedCpu();
}
function act(a, arg) {
  /* 「CPUならどうするか」を調べている時は、手を実行せずに覚えるだけ（18-learn.js） */
  if (CPU_DRY) {
    CPU_DRY.got = [a, Array.isArray(arg) ? arg.slice() : arg];
    return;
  }
  /* オンライン対戦の子：手は親に送り、親が進めた結果を待つ */
  if (onlineChild()) return Online.sendAct([[a, arg]]);
  const w = G && G.wait;
  if (!w || G.busy) return;
  if (G.tut && !Tutor.ok(a, arg)) return;
  if (!G.p[w.who].cpu && !actDepth) {
    snap();
    learnCount(); /* 試合のまとめに出す手数（18-learn-rec.js） */
  }
  if (!SIM && !ACT_ON) ACT = null; // CPUの途中の選択の先読み（13b-cpu-deep.js）は、CPUが自分で打った手の間だけ
  actDepth++;
  try {
    return act0(a, arg);
  } finally {
    actDepth--;
  }
}
function act0(a, arg) {
  const w = G && G.wait;
  if (!w || G.busy) return;
  const p = G.p[w.who];
  if (a === 'servechoice') {
    G.server = arg ? w.who : w.who ^ 1;
    G.serverSet = true;
    log(`${G.p[G.server].name} がサーブ権を得ました`);
    G.p.forEach(q => draw(q, 6));
    G.mq = [G.server, G.server ^ 1];
    return nextMull();
  }
  if (a === 'mull') {
    const back = p.hand.filter(i => arg.includes(i.u));
    if (back.length) {
      p.hand = p.hand.filter(i => !arg.includes(i.u));
      p.deck.push(...back);
      shuffle(p.deck);
      draw(p, 6 - p.hand.length);
      log(`${p.name}：${back.length}枚を引き直し`);
    } else log(`${p.name}：引き直しなし`);
    return nextMull();
  }
  if (a === 'choose') return choose(arg);
  if (a === 'appear') {
    if (!w.area) return; /* 登場を選ぶ場面でない時に届いた操作（オンライン対戦で二重に届いた時など） */
    const list = arg.map(u => p.hand.find(i => i.u === u)).filter(Boolean);
    const err = validAppear(w.area, list);
    if (err) return;
    return doAppear(list);
  }
  if (a === 'noappear') {
    log(`${p.name}：キャラを登場させられない`);
    return lost('登場なし');
  }
  if (a === 'event') {
    const i = p.hand.find(x => x.u === arg);
    if (i && evPlayable(p, i)) playEvent(i);
    return;
  }
  if (a === 'hskill') {
    const i = handSkills(p).find(x => x.u === arg);
    if (i) useHand(i);
    return;
  }
  if (a === 'tskill') {
    const i = trigSkills(p).find(x => x.u === arg);
    if (i) useTrig(i);
    return;
  }
  if (a === 'pass') return passFree();
  if (a === 'lost') {
    log(`${p.name}：ロストを宣言`);
    return lost('ロスト宣言');
  }
}
function nextMull() {
  if (!G.mq.length) {
    for (const p of G.p) {
      for (let k = 0; k < 2; k++) if (p.deck.length) p.set.push(p.deck.pop());
    }
    log('各プレイヤーがセットカード2枚を配置');
    return startSet();
  }
  ask(G.mq.shift(), 'mulligan');
}
