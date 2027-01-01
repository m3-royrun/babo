/* バボカ!!BREAK 対戦シミュレーター — 16c-online.js
 * オンライン対戦のうち、バボカの部分：盤面の送り方・子の手と選ぶ画面・1手戻る
 * ルームの出入り・つなぎ直し・開き直した時・もう一度対戦の土台は 16v-online-core.js（カードゲームと共用）
 *   ・ゲームを進めるのは親の端末だけ（シャッフルも親）。子は自分の手を親に送り、親から届いた盤面を表示する
 *   ・子に送る盤面では、親の手札・デッキ・セットカードと、子自身のデッキ・セットカードを裏向き（枚数だけ）にする
 *   ・スキルの途中で子が選ぶ時は、親が子の端末に選ぶ画面を出してもらう（pick → remotePick）
 *   ・親の盤面は、IndexedDB に控える（カードの重なりなどをそのままの形で残せる）
 *   ・「1手戻る」：どちらも、自分の番の間だけ、自分の手を続けて6回まで戻せる（UNDO_MAX。次の手を選ぶとまた数え直す）。相手の番になったら戻せない（子は親にたのむ）。戻すと2人の画面に「〇〇が1手戻った」と出す（16i-clock.js の undoCut）
 *   ・オンライン対戦の対戦記録は残さない
 * やりとりは Supabase Realtime の Broadcast（非公開チャンネル。そのルームの2人だけが入れる）で行い、サーバーには残さない。
 * 相手から届いたものは「データ」：形を確かめ、画面に出す文字は esc() を通す（HTML は受け取らない）
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* オンライン対戦の子の端末か（子は手を親に送るだけで、ゲームは進めない） */
const onlineChild = () => !!(G && G.online && G.online.role === 'child');
/* who がこの端末で操作しない側（オンライン対戦の相手）か */
const onlineRemote = who => !!(G && G.online && who !== G.online.me);

/* ========== 盤面を送る形にする（親）・もどす（子） ========== */
/* 見えないカード（裏向き）の代わり */
const HIDDEN_C = Object.freeze({ id: '?', no: '', name: '？', type: 'char', aff: '', grade: '', pos: '', text: '', ph: [], sv: null, bl: null, rc: null, ts: null, at: null });
/* 子に送らない、この端末だけの表示の状態など */
const ON_SKIP = new Set(['online', 'learn', 'from', 'sel', 'showLog', 'hideWin', 'peek', 'hide', 'pause', 'fast', 'holder', 'switchTo']);
const isInst = o => !!o && typeof o === 'object' && typeof o.u === 'number' && !!o.c && typeof o.c === 'object' && !!o.m && !!o.fx;
function onEncode() {
  /* 子（P2）に見せないカード：親の手札・デッキ・セット、子のデッキ・セット（並び順も秘密） */
  const hid = new Set([...G.p[0].hand, ...G.p[0].deck, ...G.p[0].set, ...G.p[1].deck, ...G.p[1].set]);
  const key = new Map(),
    pool = {};
  let h = 0;
  const inst = i => {
    if (key.has(i)) return key.get(i);
    if (hid.has(i)) {
      const k = 'h' + ++h;
      key.set(i, k);
      pool[k] = 0;
      return k;
    }
    const k = 'u' + i.u,
      e = {};
    key.set(i, k);
    pool[k] = e;
    for (const [kk, v] of Object.entries(i)) if (kk !== 'c') e[kk] = enc(v);
    /* カードの中身は、マスタと同じならIDだけ（別名などで変わっている時だけ中身ごと） */
    const b = card(i.c.id);
    if (b && JSON.stringify(b) === JSON.stringify(i.c)) e.cid = i.c.id;
    else e.c = i.c;
    return k;
  };
  const enc = v => {
    if (v == null || typeof v !== 'object') return typeof v === 'function' || typeof v === 'symbol' ? undefined : v;
    if (Array.isArray(v)) return v.map(x => (x === undefined ? null : enc(x)));
    if (isInst(v)) return { $i: inst(v) };
    if (v instanceof Map || v instanceof Set) return undefined;
    const o = {};
    for (const [k, x] of Object.entries(v)) {
      const y = enc(x);
      if (y !== undefined) o[k] = y;
    }
    return o;
  };
  const g = {};
  for (const [k, v] of Object.entries(G)) if (!ON_SKIP.has(k)) g[k] = enc(v);
  /* 親のデッキレシピは秘密 */
  Object.assign(g.p[0], { deckCards: null, deckRoles: null, deckKey: null });
  return { g, pool };
}
function onDecode(s) {
  if (!s || typeof s !== 'object' || !s.g || typeof s.g !== 'object' || !s.pool || typeof s.pool !== 'object') return null;
  const objs = Object.create(null);
  let n = 0;
  for (const k of Object.keys(s.pool)) {
    if (!/^[hu]-?\d{1,9}$/.test(k) || ++n > 2000) return null;
    objs[k] = s.pool[k] === 0 ? { u: -n, c: { ...HIDDEN_C }, m: {}, fx: {}, hid: true } : {};
  }
  let depth = 0;
  const dec = v => {
    if (typeof v === 'string') return onStr(v, Infinity);
    if (v == null || typeof v !== 'object') return typeof v === 'number' || typeof v === 'boolean' ? v : null;
    if (++depth > 60) throw new Error('deep');
    try {
      if (Array.isArray(v)) return v.map(dec);
      const ks = Object.keys(v);
      if (ks.length === 1 && ks[0] === '$i') return objs[v.$i] || { u: -1, c: { ...HIDDEN_C }, m: {}, fx: {}, hid: true };
      const o = {};
      for (const k of ks) if (k !== '__proto__') o[k] = dec(v[k]);
      return o;
    } finally {
      depth--;
    }
  };
  try {
    for (const k of Object.keys(s.pool)) {
      const e = s.pool[k];
      if (!e || typeof e !== 'object') continue;
      const o = objs[k];
      for (const kk of Object.keys(e)) if (kk !== 'c' && kk !== 'cid' && kk !== '__proto__') o[kk] = dec(e[kk]);
      const b = typeof e.cid === 'string' ? card(e.cid) : null;
      o.c = b ? JSON.parse(JSON.stringify(b)) : (e.c && masterCard(e.c)) || { ...HIDDEN_C };
      if (typeof o.u !== 'number') o.u = -1;
      if (!o.m || typeof o.m !== 'object') o.m = {};
      if (!o.fx || typeof o.fx !== 'object') o.fx = {};
    }
    const g = dec(s.g);
    /* 形の最低限の確認（盤面を描けること） */
    if (!Array.isArray(g.p) || g.p.length !== 2) return null;
    for (const p of g.p) {
      if (!p || typeof p !== 'object') return null;
      for (const z of ['hand', 'deck', 'drop', 'set', 'ev']) if (!Array.isArray(p[z])) p[z] = [];
      if (!p.court || typeof p.court !== 'object') return null;
      for (const z of ['serve', 'center', 'sides', 'receive', 'toss', 'attack']) if (!Array.isArray(p.court[z])) p.court[z] = [];
      p.name = String(p.name || '').slice(0, 20);
      p.cpu = false;
    }
    if (!Array.isArray(g.log)) g.log = [];
    if (!g.cur || typeof g.cur !== 'object') g.cur = {};
    return g;
  } catch (e) {
    return null;
  }
}

/* ========== オンライン対戦 ========== */
const ON_VER = 12; /* やりとりの形の版（親と子でちがえばつながない） */
const ON_ACTS = new Set(['servechoice', 'mull', 'choose', 'appear', 'appearlost', 'noappear', 'event', 'hskill', 'tskill', 'pass', 'lost']);
const ON_MANUAL = new Set(['off+', 'off-', 'def+', 'def-', 'inc+', 'inc-', 'draw', 'salv']);
const Online = (() => {
  let sendT = null,
    remoteNow = 0;
  const waits = new Map(); /* 親：子の返事を待っている選択 id → { items, min, max, mode, back, res } */
  let childQ = Promise.resolve(); /* 子：選ぶ画面は1つずつ出す */
  const hosting = () => N.S?.role === 'host' && N.S.phase === 'play';

  const N = makeOnline({
    ver: ON_VER,
    mv: () => MASTER?.version || 0,
    watchOver: true,
    /* 対戦に使う自分のデッキ（選んでいない・構築条件を満たさない時は、理由を err に） */
    mine(err) {
      const d = pickDeck($('#sd0').value, false);
      if (!d) return void err('デッキを選んでください');
      const k = deckCheck(d);
      if (k.errs.length) return void err('構築条件を満たしていません：' + k.errs.join('、'));
      /* ボタンを押した時のデッキの写しを使う（待っている間に選び直したり編集したりしても変わらない） */
      return { deck: JSON.parse(JSON.stringify(d)) };
    },
    hello: S => ({ deck: { name: String(S.deck.name || '').slice(0, 40), cards: { ...S.deck.cards } } }),
    accept(m, S) {
      const d = peerDeck(m.deck);
      if (!d) return 'デッキを読み取れませんでした';
      const k = deckCheck(d);
      if (k.errs.length) return '構築条件を満たしていないデッキです：' + k.errs.join('、');
      return names => {
        startGame(S.deck, d, 'online', names);
        G.online = { role: 'host', me: 0 };
        turnSig = '';
      };
    },
    hi: () => N.send({ t: 'start' }),
    /* つながり直した時：いまの盤面と、返事を待っている選択を送り直す */
    resend() {
      if (!hosting() || !G?.online) return;
      sendState();
      for (const w of waits.values()) N.send(w.msg);
    },
    sec() {
      if (N.S.role === 'host') hostSync();
    },
    clock() {
      const busy = !G || G.busy || G.picking || !G.wait;
      return { busy, mine: !busy && !!G.online && G.wait.who === G.online.me };
    },
    clear() {
      clearTimeout(sendT);
      sendT = null;
      const ws = [...waits.values()];
      waits.clear();
      for (const w of ws) w.res(null);
      done.clear();
      /* 選ぶ画面を開いたままなら閉じる */
      if (pk) {
        const cb = pk;
        pk = null;
        cb();
      }
    },
    ended() {
      G.hideWin = false;
    },
    nameOf: p => G.p[p].name,
    canUndo: host => !N.paused() && (host ? undoAt(0) >= 0 : !!G.online.un && !G.busy),
    undo: () => undoOf(0),
    keep: () => ({}) /* 盤面は、送る時に控えている（saveG） */,
    forget() {
      if (!kept) return;
      kept = false;
      gdb()
        .then(d => d.transaction('g', 'readwrite').objectStore('g').clear())
        .catch(() => {});
    },
    async load(m, k) {
      const sv = await loadG().catch(() => null);
      return sv && sv.topic === k.topic && sv.g?.wait ? sv : null;
    },
    restore(sv) {
      G = sv.g;
      G.online = { role: 'host', me: 0 };
      G.busy = G.picking = false;
      uidc = sv.uidc;
      HIST = [];
      turnSig = waitSig();
    },
    /* 前の版の控え（S に分かれていない形） */
    old: m => ({ role: m.role, phase: m.phase, code: m.code, topic: m.topic, name: m.name, peer: m.peer, deck: m.deck, no: m.no }),
    hostMsg,
    childMsg,
  });

  /* ---- 親の盤面の控え（IndexedDB） ---- */
  let odb = null,
    kept = true; /* 控えが残っているかもしれない */
  const gdb = () =>
    (odb =
      odb ||
      new Promise((res, rej) => {
        const q = indexedDB.open(CFG.ns + 'online', 1);
        q.onupgradeneeded = () => q.result.createObjectStore('g');
        q.onsuccess = () => res(q.result);
        q.onerror = () => rej(q.error);
      }));
  /* スキルの途中でない、手を待っている時の形だけを残す（途中で閉じた時は、その手の前に戻る） */
  function saveG() {
    if (!hosting() || !N.played() || !G.wait || G.busy || G.picking || waits.size) return;
    let o;
    try {
      o = structuredClone({ topic: N.S.topic, g: { ...G, online: null, sel: [] }, uidc });
    } catch (e) {
      return;
    }
    kept = true;
    gdb()
      .then(d => d.transaction('g', 'readwrite').objectStore('g').put(o, 1))
      .catch(() => {});
  }
  const loadG = () =>
    gdb().then(
      d =>
        new Promise((res, rej) => {
          const q = d.transaction('g').objectStore('g').get(1);
          q.onsuccess = () => res(q.result);
          q.onerror = () => rej(q.error);
        }),
    );
  /* ---- 手がかわった時に、子へ盤面を送る（親。1秒ごと。時間制限はない） ---- */
  let turnSig = '';
  const waitSig = () => (G.wait ? `${G.wait.who}|${G.wait.kind}|${G.wait.area || ''}|${G.log.length}` : '');
  function hostSync() {
    if (!N.played() || N.paused()) return;
    const sig = G.busy || G.picking ? '' : waitSig();
    if (sig && sig !== turnSig) sendState();
    turnSig = sig;
  }
  /* ---- 開いている選ぶ画面。cb … 対戦が終わった時に、自動で選んで閉じる。返り値は、選び終わった時に呼ぶ関数 ---- */
  let pk = null;
  function pickOpen(cb) {
    pk = cb;
    return () => {
      if (pk === cb) pk = null;
    };
  }

  /* ===== 親 ===== */
  function hostMsg(m) {
    if (m.t === 'picked') return gotPick(m);
    if (m.t === 'viewed') {
      const w = waits.get(m.id);
      if (w && w.view) {
        waits.delete(m.id);
        w.res();
      }
      return;
    }
    if (m.t === 'undo') {
      if (Number.isInteger(m.n) && m.n > undoN) undoOf(1);
      return sendState();
    }
    remoteNow++;
    try {
      if (m.t === 'act') hostAct(m.list);
      else if (m.t === 'manual') {
        const w = G.wait;
        if (w && w.who === 1 && w.kind === 'free' && !G.busy && !G.picking && !G.over && ON_MANUAL.has(m.k)) manual(m.k);
      } else if (m.t === 'mmove') {
        const w = G.wait,
          okZ = z => z == null || /^(hand|drop|ev|deckTop|deckBottom|[gt]:(serve|center|receive|toss|attack))$/.test(z);
        if (w && w.who === 1 && w.kind === 'free' && !G.busy && !G.picking && !G.over && okZ(m.src) && okZ(m.dst)) manualMove(m.src || null, m.dst || null);
      } else if (m.t === 'resign') {
        if (!G.over) {
          G.over = { winner: 0, why: '投了' };
          G.wait = null;
          log(`${G.p[1].name} 投了。${G.p[0].name} の勝利`, 1);
          if (view === 'game') renderGame();
        }
      }
    } finally {
      remoteNow--;
    }
    /* 何も変わらなかった時も、子が待ち続けないように、いまの盤面を返す */
    sendState();
  }
  /* 子のデッキ：マスタにあるカードだけ・枚数は整数 */
  function peerDeck(x) {
    if (!x || typeof x !== 'object' || !x.cards || typeof x.cards !== 'object') return null;
    const cards = {};
    let n = 0;
    for (const [id, k] of Object.entries(x.cards)) {
      if (++n > 80) return null;
      if (!card(id) || !Number.isInteger(k) || k < 1 || k > 40) return null;
      cards[id] = k;
    }
    return { name: onClean(String(x.name || '').slice(0, 40), 'デッキ').slice(0, 40), cards };
  }
  function cleanArg(a, v) {
    const ints = (x, n) => (Array.isArray(x) ? x.filter(Number.isInteger).slice(0, n) : []);
    if (a === 'servechoice') return !!v;
    if (a === 'mull') return ints(v, 10);
    if (a === 'appear' || a === 'appearlost') return ints(v, 3);
    if (a === 'choose') return v === 'block' ? 'block' : 'receive';
    if (a === 'event' || a === 'hskill' || a === 'tskill') return Number.isInteger(v) ? v : -1;
    return undefined;
  }
  function hostAct(list) {
    if (!Array.isArray(list) || !list.length || list.length > 3) return;
    for (const step of list) {
      if (!Array.isArray(step)) return;
      const [a, v, cond] = step;
      const w = G.wait;
      if (!w || w.who !== 1 || G.busy || G.picking || G.over || !ON_ACTS.has(a)) return;
      if (cond && (typeof cond !== 'object' || w.kind !== cond.kind || w.area !== cond.area)) return;
      act(a, cleanArg(a, v));
    }
  }
  /* ---- 1手戻る：who が選んだばかりの1手の前の盤面（08-engine.js の snap が控えたもの）に、2人とも戻す ---- */
  let undoN = 0; /* 最後に戻した時の番号（それより前の盤面を見て押したものは受けない） */
  /* 戻せるのは、いまも自分の番で、同じターンの中で、あとに相手が動いていない時。続けて UNDO_MAX 回まで（次の手を選ぶと、また最初から数える） */
  let backN = 0, /* 続けて戻した回数 */
    backTop = null; /* 戻したあとの、いちばん新しい控え（変わっていたら、次の手を選んだということ） */
  const backs = () => (HIST.at(-1) === backTop ? backN : 0);
  const undoAt = who => {
    if (!N.played() || !G.wait || G.wait.who !== who || G.busy || G.picking || waits.size || backs() >= UNDO_MAX) return -1;
    const i = HIST.length - 1,
      h = HIST[i];
    return h && h.wait && h.wait.who === who && h.setNo === G.setNo && h.turnNo === G.turnNo ? i : -1;
  };
  function undoOf(who) {
    const i = undoAt(who);
    if (i < 0) return;
    const nm = G.p[who].name,
      o = G.online,
      { hide, peek, showLog } = G;
    backN = backs() + 1;
    G = HIST.pop();
    backTop = HIST.at(-1);
    Object.assign(G, { online: o, sel: [], busy: false, picking: false, hide, peek, showLog });
    G.log.push({ t: `— ${nm} が1手戻しました —`, s: false });
    undoN = ++N.seq;
    turnSig = '';
    N.send({ t: 'undid', p: who });
    if (view === 'game') renderGame();
    undoCut(nm);
    sendState();
  }
  /* 盤面を送る（描きなおしのたびに呼ばれるので、少しまとめて送る） */
  function queueState() {
    if (!hosting() || (typeof SIM !== 'undefined' && SIM)) return;
    if (!sendT) sendT = setTimeout(sendState, 100);
  }
  function sendState() {
    clearTimeout(sendT);
    sendT = null;
    if (!hosting() || !G?.online) return;
    try {
      N.send({ t: 'state', no: N.S.no, n: ++N.seq, s: onEncode(), un: +(undoAt(1) >= 0) });
      if (N.played()) saveG();
      else N.forget();
    } catch (e) {
      console.error(e);
    }
  }
  /* 親から子への知らせ（トースト）：子の操作を処理している時と、子の番の時 */
  function fwdToast(m) {
    if (!hosting()) return;
    if (remoteNow || (G && G.wait && G.wait.who === 1)) N.send({ t: 'toast', m: String(m).slice(0, 200) });
  }
  /* 子に選んでもらう */
  function remotePick(who, title, items, min, max, mode) {
    return new Promise(res => {
      const id = ++N.seq;
      const mo = typeof mode === 'object' && mode ? mode : {};
      const lite = { uniq: mode === 'uniq' || !!mo.uniq, back: !!mo.back, order: !!mo.order, sort: !!mo.sort };
      const msg = { t: 'pick', id, title: String(title).slice(0, 300), min, max, mode: lite, items: items.map(serItem) };
      /* 届いた答えの形がおかしい時は、CPUと同じ考え方で選ぶ（gotPick） */
      waits.set(id, { who, msg, items, min, max, back: lite.back, res: v => res(v == null ? cpuPickVals(items, min, max, mode) : v) });
      sendState();
      N.send(msg);
    });
  }
  function htmlText(h) {
    try {
      return new DOMParser().parseFromString(String(h), 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
    } catch (e) {
      return '';
    }
  }
  function serItem(x) {
    const o = {};
    if (x.label != null) o.l = String(x.label);
    if (x.group) o.g = String(x.group);
    if (x.cur) o.cur = 1;
    if (x.name) o.nm = String(x.name);
    const pk = x.html && x.html.pk;
    if (pk) o.pk = { u: pk.u, cid: pk.cid, n: pk.n, sub: pk.sub };
    else if (x.html) o.t = htmlText(x.html);
    if (x.val && x.val.c) o.vc = { cid: x.val.c.id, n: x.val.c.name };
    return o;
  }
  function gotPick(m) {
    const w = waits.get(m.id);
    if (!w || w.view) return;
    waits.delete(m.id);
    if (m.r === 'back' && w.back) return w.res(BACK);
    const ix = Array.isArray(m.r) ? [...new Set(m.r.filter(n => Number.isInteger(n) && n >= 0 && n < w.items.length))] : [];
    const nk = w.msg.mode.uniq ? ix.map(n => w.items[n].name).filter(Boolean).map(nameKey) : [];
    if (new Set(nk).size < nk.length || ix.length < w.min || ix.length > w.max || (m.r === 'back' && !w.back)) return w.res(null);
    w.res(ix.map(n => w.items[n].val));
  }
  /* 公開されたカードを子にも見せる（子が閉じるまで待つ） */
  function remoteView(title, list, btn) {
    return new Promise(res => {
      const id = ++N.seq;
      const msg = { t: 'view', id, title: String(title).slice(0, 300), btn: String(btn || 'OK').slice(0, 20), cards: list.map(i => ({ u: i.u, cid: i.c.id, n: i.c.name })) };
      waits.set(id, { view: true, msg, res });
      sendState();
      N.send(msg);
    });
  }

  /* ===== 子 ===== */
  /* 受け取った選択：id → 送った返事（まだ選んでいない間は null）。同じものがもう一度届いたら、返事だけ送り直す */
  const done = new Map();
  let picking = 0; /* いま選んでいる選択の id */
  function childMsg(m) {
    if (m.t === 'start' || m.t === 'state') {
      if (N.S.phase === 'join') {
        N.S.phase = 'play';
        toast('対戦を始めます');
        playStart('online');
        N.save();
      }
      if (m.t === 'state') {
        gotState(m);
      }
      return;
    }
    if (N.S.phase !== 'play') return;
    if (m.t === 'toast' && typeof m.m === 'string') return toast(m.m.slice(0, 200));
    if (m.t === 'fx') return recvFx(m);
    const isPick = m.t === 'pick' && Array.isArray(m.items);
    if (Number.isInteger(m.id) && (isPick || (m.t === 'view' && Array.isArray(m.cards)))) {
      if (done.has(m.id)) return void (done.get(m.id) && N.send(done.get(m.id)));
      done.set(m.id, null);
      childQ = childQ.then(() => (done.get(m.id) === null ? (isPick ? childPick(m) : childView(m)) : 0)).catch(e => console.error(e));
    }
  }
  function gotState(m) {
    if (!Number.isInteger(m.n) || m.n <= N.lastN) return;
    const g = onDecode(m.s);
    if (!g) return;
    N.lastN = m.n;
    const no = onNo(m.no),
      next = !!N.S.no && no > N.S.no; /* もう一度対戦が始まった */
    N.S.no = no;
    if (next) {
      N.S.ag = N.S.agp = 0;
      picking = 0;
      done.clear();
    }
    const old = next ? null : G;
    g.online = { role: 'child', me: 1, un: m.un === 1 };
    if (old && old.online && old.online.ended) g.online.ended = old.online.ended;
    /* 選ぶ画面を開いている間に盤面が届いても、選んでいる途中のままにする */
    if (picking) g.picking = true;
    const w = g.wait,
      ow = old && old.online ? old.wait : null;
    const inHand = u => g.p[1].hand.some(i => i.u === u);
    g.sel = [];
    if (w && ow && w.who === 1 && ow.who === 1 && w.kind === ow.kind && w.area === ow.area && !old.busy) g.sel = (old.sel || []).filter(inHand);
    /* ブロックでカードをスワイプした時：届いた「ブロックで出す」番に、そのカードを置いておく */
    const ps = Online.pendSel;
    if (ps && w && w.who === 1 && !g.busy) {
      if (w.kind === ps.kind && w.area === ps.area) g.sel = ps.sel.filter(inHand);
      Online.pendSel = null;
    }
    if (old && old.online) {
      g.showLog = old.showLog;
      if (old.over && g.over) g.hideWin = old.hideWin;
    }
    G = g;
    N.S.peer = g.p[0].name;
    if (g.over) N.forget();
    if (next) {
      toast('対戦を始めます');
      playStart('online');
      show('game');
      return N.save();
    }
    if (view === 'game') renderGame();
    else if (old == null || !old.online) show('game');
    else if (view === 'play') renderSetup();
  }
  const cardOf = (cid, nm) => {
    const b = typeof cid === 'string' ? card(cid) : null;
    return { ...(b ? JSON.parse(JSON.stringify(b)) : HIDDEN_C), name: onStr(nm || (b && b.name) || '？', 60) };
  };
  const instOf = (u, cid, nm) => {
    const i = G && typeof u === 'number' ? findU(u) : null;
    return i && !i.hid && i.c.id === cid ? i : { u: typeof u === 'number' ? u : -1, c: cardOf(cid, nm), m: {}, fx: {} };
  };
  async function childPick(m) {
    if (!N.S || N.S.phase !== 'play' || !G) return;
    const items = m.items.slice(0, 200).map((o, n) => {
      o = o && typeof o === 'object' ? o : {};
      const s = v => (v == null ? undefined : onStr(v, 300));
      const it = { label: s(o.t) ?? s(o.l) ?? '', group: s(o.g), cur: !!o.cur, name: s(o.nm) };
      if (o.pk && typeof o.pk === 'object') it.html = pkHTML(instOf(o.pk.u, o.pk.cid, o.pk.n), s(o.pk.sub));
      it.val = o.vc && typeof o.vc === 'object' ? { n, c: cardOf(o.vc.cid, o.vc.n) } : { n };
      return it;
    });
    const md = m.mode && typeof m.mode === 'object' ? m.mode : {};
    const min = Number.isInteger(m.min) ? m.min : 1,
      max = Number.isInteger(m.max) ? m.max : 1;
    picking = m.id;
    const r = await pick(G.online.me, String(m.title || ''), items, min, max, { mode: 'best', uniq: !!md.uniq, back: !!md.back, order: !!md.order, sort: !!md.sort });
    picking = 0;
    answer(m.id, { t: 'picked', id: m.id, r: r === BACK ? 'back' : r.map(v => v.n) });
  }
  function answer(id, o) {
    if (done.has(id)) done.set(id, o);
    N.send(o);
  }
  async function childView(m) {
    if (!N.S || N.S.phase !== 'play' || !G) return;
    const list = m.cards.slice(0, 60).map(o => instOf(o && o.u, o && o.cid, o && o.n));
    openDlg(
      `<h3>${esc(String(m.title || ''))}</h3><div class="pick">${list.map(i => `<div class="pkrow">${pkHTML(i)}</div>`).join('')}</div><button value="x" class="pri">${esc(String(m.btn || 'OK'))}</button>`,
    );
    await new Promise(r => dlg.addEventListener('close', r, { once: true }));
    answer(m.id, { t: 'viewed', id: m.id });
  }
  /* 子：自分の手を親に送る（結果の盤面が届くまで「処理中」にする） */
  function sendAct(list) {
    if (!onlineChild() || !N.S || N.S.phase !== 'play') return;
    const w = G.wait;
    if (!w || w.who !== G.online.me || G.busy || G.over) return;
    if (N.paused() || !N.send({ t: 'act', list })) return toast('通信が戻るまで待ってください');
    G.busy = true;
    renderGame();
  }

  return Object.assign(N.api, { sendAct, pickOpen, queueState, fwdToast, remotePick, remoteView, pendSel: null });
})();

/* ---- ルームの画面（16h-room.js）に渡すもの ---- */
const ON_WHAT = 'デッキ',
  ON_NOTE = 'ほかのアプリに切りかえても、戻ればそのまま待てます。',
  onLock = S => deckLock(S); /* 16b-deck-lock.js */
function onLeft() {
  G.online.ended = 'あなたが退出しました';
}
