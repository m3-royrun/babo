/* バボカ!!BREAK 対戦シミュレーター — 16-selftest.js
 * 自己テスト（管理者用 →「自己テスト」タブ）：スキル処理を直したあとやカードを追加したあとに、壊れていないかを確かめる
 *   1. カードごとのスキルチェック：スキルのあるカードを1枚ずつ、用意した盤面で実際に動かす
 *   2. CPU同士の試合：何試合か最後まで流して、エラーや止まる場面がないかを見る
 * 「手動で処理」になった文・読めなかった条件やコスト・エラーを一覧にし、結果を文章でコピーできる
 * 対戦中の試合があっても、テスト中は脇に置いておき、終わったら元に戻す
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* ========== 自己テスト ========== */
const realTimeout = window.setTimeout.bind(window);
const stSleep = ms => new Promise(r => realTimeout(r, ms));
let STEST = null, // 実行中の状態
  STRES = store.get('vbsim.selftest', null); // 最後の結果
/* テスト中だけ、乱数・待ち時間・はい/いいえの質問を差し替える。stLeave で全部元に戻す */
function stEnter(seed) {
  const S = { G, HIST, uidc, random: Math.random, timeout: window.setTimeout, ask2 };
  clearTimeout(cpuT);
  window.selfTestBusy = true;
  Math.random = simRand(seed); // 同じ seed なら同じ乱数の並び（結果を再現できる）
  window.setTimeout = (f, t, ...a) => realTimeout(f, 0, ...a);
  /* CPUが答える質問のうち、「条件が読めない」「コストが読めない」ものを記録する */
  ask2 = (who, q, ...rest) => {
    if (STEST && STEST.asks) STEST.asks.push(q);
    return S.ask2(who, q, ...rest);
  };
  return S;
}
function stLeave(S) {
  clearTimeout(cpuT);
  Math.random = S.random;
  window.setTimeout = S.timeout;
  ask2 = S.ask2;
  G = S.G;
  HIST = S.HIST;
  uidc = S.uidc;
  window.selfTestBusy = false;
  if (G) {
    renderGame();
    if (G.wait && !G.over && !G.pause && G.p[G.wait.who].cpu) schedCpu();
  } else $('#game').innerHTML = '';
}

/* ---------- テスト用のデッキ ---------- */
/* 所属ごとに、その所属のカードから40枚のデッキを作る（同じテキストのパラレルは1種類として数える） */
function stGroups() {
  const g = new Map();
  for (const c of DB) {
    if (c.type !== 'char' && c.type !== 'event') continue;
    const a = affsOf(c)[0] || 'その他';
    if (!g.has(a)) g.set(a, new Map());
    g.get(a).set(c.name + '|' + normT(c.text), c);
  }
  return [...g]
    .map(([aff, m]) => ({ aff, cards: [...m.values()] }))
    .filter(x => x.cards.filter(c => c.type === 'char').length >= 5);
}
function stDeck(grp) {
  const pool = shuffle(grp.cards.slice()),
    cards = {};
  for (let j = 0; j < 40; j++) {
    const c = pool[j % pool.length];
    cards[c.id] = (cards[c.id] || 0) + 1;
  }
  return { id: 'selftest-' + grp.aff, name: grp.aff + '（自動）', cards };
}

/* ---------- 1. カードごとのスキルチェック ---------- */
const AREA_PHASE = { serve: 'serve', block: 'block', receive: 'receive', toss: 'toss', attack: 'attack' };
/* 両方のプレイヤーに、コート（ガッツ付き）・手札・イベントエリア・ドロップ・セットカードをひと通り用意する */
function stBoard() {
  for (const p of G.p) {
    const take = f => {
      const k = p.deck.findIndex(i => f(i.c));
      return k >= 0 ? p.deck.splice(k, 1)[0] : null;
    };
    const ch = () => take(c => c.type === 'char');
    for (const a of ALLA)
      for (let k = 0; k < 3; k++) {
        const i = ch();
        if (i) p.court[a].push(i);
      }
    const s = ch();
    if (s) p.court.sides.push(s);
    for (let k = 0; k < 2; k++) {
      const i = take(c => c.type === 'event');
      if (i) p.ev.push(i);
    }
    for (const z of [p.drop, p.drop, p.drop, p.set, p.set]) if (p.deck.length) z.push(p.deck.pop());
  }
}
function stFreshTurn(phase) {
  G.turn = 0;
  G.phase = phase;
  G.inc = phase === 'serve' ? null : { off: 4 };
  G.cur = {
    offAdd: 0,
    defAdd: 0,
    feint: null,
    used: {},
    t1: {},
    buff: [],
    selfNull: [],
    opp: newPend(),
    doshats: [],
    apass: 0,
    blockout: null,
  };
}
/* 1枚のカードのスキルを、そのカードが使われる場面に置いて動かす */
async function stCheckCard(c, groups) {
  const sk = skillsOf(c)[0],
    r = { c, manual: [], conds: [], costs: [], errs: [], notes: [] };
  if (!sk || sk.kind === 'alias') return r;
  const w = skillWhere(c);
  if (w.ng) r.notes.push(w.text);
  if (sk.kind === 'trig' && sk.trigger && !trigParse(sk)) r.notes.push(`発動の条件が読めない：${sk.trigger}`);
  const own = groups.find(g => g.aff === affsOf(c)[0]) || groups[0],
    other = groups.find(g => g !== own) || own;
  startGame(stDeck(own), stDeck(other), 'cvc');
  G.p.forEach(q => (q.cpuW = { ...CPU_W, look: 0 })); // 自己テストは先読みなしで速く
  G.pause = true;
  clearTimeout(cpuT);
  stBoard();
  const P0 = G.p[0],
    inst = mkInst(JSON.parse(JSON.stringify(c)));
  let phase = 'attack';
  if (sk.kind === 'appear') {
    const a = sk.areas[0] === 'any' || !sk.areas[0] ? 'attack' : sk.areas[0];
    P0.court[a === 'block' ? 'center' : a].push(inst);
    phase = AREA_PHASE[a] || 'attack';
  } else if (sk.kind === 'trig') {
    const tp = trigParse(sk) || {};
    const a = tp.onTop && tp.area ? tp.area : 'attack';
    P0.court[a === 'block' ? 'center' : a].push(inst);
    phase = tp.phase || AREA_PHASE[a] || 'attack';
  } else if (sk.kind === 'hand') {
    P0.hand.push(inst);
    phase = sk.phases[0] || 'receive';
  } else if (sk.kind === 'event') {
    P0.ev.push(inst);
    phase = evPh(c)[0] || 'attack';
  }
  stFreshTurn(phase);
  const n0 = G.log.length,
    e0 = ERRLOG.length;
  STEST.asks = [];
  try {
    const done = runSkill(0, sk, inst, { fromHand: sk.kind === 'appear' });
    const t = await Promise.race([done.then(() => 'ok'), stSleep(5000).then(() => 'timeout')]);
    if (t === 'timeout') r.errs.push('5秒たっても処理が終わらない');
  } catch (e) {
    r.errs.push(String((e && e.message) || e));
  }
  await stSleep(0);
  r.errs.push(...ERRLOG.slice(e0));
  r.manual = G.log
    .slice(n0)
    .map(x => x.t)
    .filter(t => /^（手動で処理）/.test(t))
    .map(t => t.replace('（手動で処理）', ''));
  for (const q of STEST.asks) {
    let m;
    if ((m = q.match(/^条件「(.+)」を満たしていますか？$/))) r.conds.push(m[1]);
    else if ((m = q.match(/^「(.+?)」を払ってスキルを使いますか？/))) r.costs.push(m[1]);
  }
  STEST.asks = null;
  return r;
}

/* ---------- 2. CPU同士の試合 ---------- */
async function stGame(d0, d1) {
  const e0 = ERRLOG.length,
    t0 = Date.now();
  startGame(d0, d1, 'cvc');
  G.p.forEach(q => (q.cpuW = { ...CPU_W, look: 0 })); // 自己テストは先読みなしで速く
  G.fast = true;
  let last = -1,
    still = 0,
    stuck = '';
  while (!G.over && !STEST.stop) {
    await stSleep(50);
    if (G.log.length === last) {
      if (++still > 60) stuck = '3秒以上、試合が進まなくなった';
    } else {
      still = 0;
      last = G.log.length;
    }
    if (G.log.length > 5000) stuck = 'ログが5000行を超えた（同じ処理をくり返している可能性）';
    if (Date.now() - t0 > 60000) stuck = '1分たっても試合が終わらない';
    if (stuck) break;
  }
  const lines = G.log.map(x => x.t);
  return {
    name: `${d0.name} vs ${d1.name}`,
    winner: G.over ? G.p[G.over.winner].name : '',
    lines: lines.length,
    stuck: stuck
      ? `${stuck}（${PH[G.phase] || G.phase}・${G.wait ? G.wait.kind : '待ちなし'}）／直前：${lines.slice(-3).join(' → ')}`
      : '',
    manual: lines.filter(t => /^（手動で処理）/.test(t)).map(t => t.replace('（手動で処理）', '')),
    errs: ERRLOG.slice(e0),
  };
}

/* ---------- 実行と結果 ---------- */
async function runSelfTest(opt) {
  const groups = stGroups();
  if (!groups.length) return { msg: 'テストに使えるカードがありません（所属ごとにキャラが5枚以上必要です）' };
  const seed = opt.seed || (Date.now() % 100000) + 1;
  const res = { at: Date.now(), seed, opt, cards: [], games: [], nCards: 0 };
  STEST = { stop: false, asks: null };
  const S = stEnter(seed);
  try {
    if (opt.cards) {
      const seen = new Map();
      for (const c of DB) {
        if (!hasSkill(c)) continue;
        const k = c.type + '|' + normT(c.text);
        if (seen.has(k)) seen.get(k).others.push(c);
        else seen.set(k, { c, others: [] });
      }
      const list = [...seen.values()];
      res.nCards = list.length;
      for (let n = 0; n < list.length && !STEST.stop; n++) {
        if (n % 5 === 0) {
          opt.progress(`カードごとのスキルチェック ${n} / ${list.length}`);
          await stSleep(0);
        }
        const r = await stCheckCard(list[n].c, groups);
        r.same = list[n].others.length;
        res.cards.push(r);
      }
    }
    if (opt.games) {
      const mine = DECKS.filter(d => Object.keys(d.cards || {}).length);
      for (let n = 0; n < opt.n && !STEST.stop; n++) {
        opt.progress(`CPU同士の試合 ${n + 1} / ${opt.n}`);
        let d0, d1;
        if (opt.decks === 'mine' && mine.length) {
          d0 = mine[(Math.random() * mine.length) | 0];
          d1 = mine[(Math.random() * mine.length) | 0];
        } else {
          const a = groups[(Math.random() * groups.length) | 0],
            b = groups[(Math.random() * groups.length) | 0];
          d0 = stDeck(a);
          d1 = stDeck(b);
        }
        res.games.push(await stGame(d0, d1));
      }
    }
  } finally {
    res.stopped = STEST.stop;
    STEST = null;
    stLeave(S);
  }
  return res;
}
/* 結果を「要対応」「読めない文」などの区分にまとめる（画面表示とコピー用の文章で共通） */
function stSections(res) {
  const lab = c => `${c.name}（${c.no || c.id}）`;
  const by = (list, key) => {
    const m = new Map();
    for (const [t, who] of list) {
      if (!m.has(t)) m.set(t, new Set());
      m.get(t).add(who);
    }
    return [...m].map(
      ([t, w]) => `「${t}」— ${[...w].slice(0, 4).join('、')}${w.size > 4 ? ` ほか${w.size - 4}` : ''}`,
    );
  };
  const C = res.cards,
    Gm = res.games;
  return [
    {
      title: 'エラーが出たカード',
      level: 'e',
      items: C.filter(r => r.errs.length).map(r => `${lab(r.c)}：${r.errs.join(' / ')}`),
    },
    {
      title: 'エラーが出た試合',
      level: 'e',
      items: Gm.filter(g => g.errs.length).map(g => `${g.name}：${g.errs.join(' / ')}`),
    },
    {
      title: '進まなくなった試合',
      level: 'e',
      items: Gm.filter(g => g.stuck).map(g => `${g.name}：${g.stuck}`),
    },
    {
      title: '「手動で処理」になった文',
      level: 'w',
      note: 'どのルール表にも当てはまらなかった文です。ここに出た文を伝えてもらえれば、表に足して対応できます',
      items: by([
        ...C.flatMap(r => r.manual.map(t => [t, lab(r.c)])),
        ...Gm.flatMap(g => g.manual.map(t => [t, '試合 ' + g.name])),
      ]),
    },
    {
      title: '読めなかった条件（〜の場合）',
      level: 'w',
      items: by(C.flatMap(r => r.conds.map(t => [t, lab(r.c)]))),
    },
    {
      title: '読めなかったコスト（〜すれば使える）',
      level: 'w',
      items: by(C.flatMap(r => r.costs.map(t => [t, lab(r.c)]))),
    },
    {
      title: '使う場面や発動の条件が読めないカード',
      level: 'w',
      items: C.filter(r => r.notes.length).map(r => `${lab(r.c)}：${r.notes.join(' / ')}`),
    },
    {
      title: '試合の結果',
      level: 'i',
      items: Gm.map(g => `${g.name}：${g.winner ? g.winner + 'の勝ち' : '途中で終了'}（ログ${g.lines}行）`),
    },
  ];
}
function stReport(res) {
  const d = new Date(res.at);
  const head = [
    `バボカ!!BREAK 対戦シミュレーター 自己テスト結果（${d.toLocaleString()}）`,
    `seed ${res.seed}・カード${DB.length}枚・スキルチェック${res.cards.length}種類・試合${res.games.length}${res.stopped ? '（途中で中止）' : ''}`,
  ];
  const body = stSections(res)
    .filter(s => s.items.length)
    .map(s => `■ ${s.title}（${s.items.length}件）\n` + s.items.map(t => '・' + t).join('\n'));
  return head.join('\n') + '\n\n' + (body.join('\n\n') || '問題は見つかりませんでした');
}

/* ---------- 画面 ---------- */
let stOpt = (STRES && STRES.opt) || { cards: true, games: true, n: 10, decks: 'auto' };
function renderSelfTest() {
  const busy = !!STEST,
    o = stOpt,
    sel = (v, list) =>
      list
        .map(([k, t]) => `<option value="${k}"${String(v) === String(k) ? ' selected' : ''}>${t}</option>`)
        .join('');
  $('#atest').innerHTML =
    `<p class="mute mt6">スキル処理を直したあとやカードを追加したあとに、壊れていないかを確かめます。対戦中の試合はそのまま残ります。</p>
<div class="box stopt">
  <label class="row"><input type="checkbox" id="stc"${o.cards ? ' checked' : ''}>カードごとのスキルチェック（スキルのあるカードを1枚ずつ実際に動かす）</label>
  <label class="row"><input type="checkbox" id="stg"${o.games ? ' checked' : ''}>CPU同士の試合</label>
  <div class="row">
    <label class="grow">試合数<select id="stn">${sel(
      o.n,
      [4, 10, 20, 40].map(n => [n, n + '試合']),
    )}</select></label>
    <label class="grow">デッキ<select id="std">${sel(o.decks, [
      ['auto', '所属ごとの自動デッキ'],
      ['mine', '登録してあるデッキ'],
    ])}</select></label>
  </div>
  <div class="row"><button type="button" class="hot f1" id="stgo"${busy ? ' disabled' : ''}>自己テストを実行</button>${busy ? '<button type="button" class="ng" id="ststop">中止</button>' : ''}</div>
  <p id="stprog" class="mute m0"></p>
</div>
<div id="stres"></div>`;
  renderSelfTestResult();
}
function renderSelfTestResult() {
  const el = $('#stres');
  if (!el) return;
  const res = STRES;
  if (!res) {
    el.innerHTML = '';
    return;
  }
  if (res.msg) {
    el.innerHTML = `<p class="bad">${esc(res.msg)}</p>`;
    return;
  }
  const sec = stSections(res),
    bad = sec.filter(s => s.level === 'e').reduce((n, s) => n + s.items.length, 0),
    unread = sec.filter(s => s.level === 'w').reduce((n, s) => n + s.items.length, 0);
  el.innerHTML = `<h3 class="mt6 mb8">結果（${esc(new Date(res.at).toLocaleString())}${res.stopped ? '・途中で中止' : ''}）</h3>
<div class="tiles"><div><i>スキルチェック</i><b>${res.cards.length}</b></div><div><i>試合</i><b>${res.games.length}</b></div><div><i>要対応</i><b class="${bad ? 'bad' : 'ok'}">${bad}</b></div><div><i>読めない</i><b class="${unread ? 'bad' : 'ok'}">${unread}</b></div></div>
<div class="row mb8"><button type="button" class="pri" id="stcopy">結果をコピー</button><button type="button" id="stagain">同じ条件でもう一度</button><span class="mute">seed ${res.seed}</span></div>
<textarea id="sttext" rows="6" hidden readonly></textarea>
<div class="chk">${sec
    .map(
      x =>
        `<details${x.items.length && x.level !== 'i' ? ' open' : ''}><summary>${esc(x.title)}<span class="n${x.items.length ? (x.level === 'e' ? ' e' : x.level === 'w' ? ' w' : '') : ''}">${x.items.length ? x.items.length + '件' : 'なし'}</span></summary>${x.note ? `<p class="mute m0 mt4">${esc(x.note)}</p>` : ''}${x.items.length ? `<ul>${x.items.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}</details>`,
    )
    .join('')}</div>`;
}
async function startSelfTest(seed) {
  if (STEST) return;
  const opt = {
    cards: $('#stc').checked,
    games: $('#stg').checked,
    n: +$('#stn').value,
    decks: $('#std').value,
    seed,
  };
  if (!opt.cards && !opt.games) return toast('テストする項目を選んでください');
  stOpt = { ...opt };
  opt.progress = t => {
    const p = $('#stprog');
    if (p) p.textContent = t;
  };
  const run = runSelfTest(opt);
  renderSelfTest();
  const res = await run;
  if (res.opt) delete res.opt.progress;
  STRES = res;
  /* 保存するのは結果の文章に必要なものだけ（カードは名前と番号だけにする） */
  if (!res.msg)
    store.set('vbsim.selftest', {
      ...res,
      cards: res.cards.map(r => ({ ...r, c: { name: r.c.name, no: r.c.no, id: r.c.id } })),
    });
  renderSelfTest();
  toast('自己テストが終わりました');
}
$('#atest').addEventListener('click', async e => {
  const id = e.target.id;
  if (id === 'stgo') startSelfTest();
  else if (id === 'ststop' && STEST) {
    STEST.stop = true;
    toast('中止しています…');
  } else if (id === 'stagain' && STRES && STRES.opt) {
    stOpt = { ...STRES.opt };
    renderSelfTest();
    startSelfTest(STRES.seed);
  } else if (id === 'stcopy' && STRES) {
    const t = stReport(STRES),
      ta = $('#sttext');
    ta.value = t;
    try {
      await navigator.clipboard.writeText(t);
      toast('結果をコピーしました');
    } catch (err) {
      ta.hidden = false;
      ta.select();
      toast('下の文章を選んでコピーしてください');
    }
  }
});
