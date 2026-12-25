/* バボカ!!BREAK 対戦シミュレーター — 16c-online.js
 * オンライン対戦：親が「ルームを作成」してルームIDを伝え、子が「ルームに参加」でIDを入れてつながる
 *   ・ゲームを進めるのは親の端末だけ（シャッフルも親）。子は自分の手を親に送り、親から届いた盤面を表示する
 *   ・子に送る盤面では、親の手札・デッキ・セットカードと、子自身のデッキ・セットカードを裏向き（枚数だけ）にする
 *   ・スキルの途中で子が選ぶ時は、親が子の端末に選ぶ画面を出してもらう（pick → remotePick）
 *   ・通信が切れたら自動でつなぎ直し、つながったら親がいまの盤面を送り直す（その間、持ち時間は止まる）。
 *     3分たっても戻らない／相手が退出した時は、その対戦は終わり
 *   ・アプリを開き直した時も同じ対戦に戻る：どちらの端末もルームの情報を、親の端末は盤面も、その端末の中にだけ控えておく
 *   ・「1手戻る」：どちらも、自分の番の間だけ、選んだばかりの1手を戻せる。続けては戻せず、相手の番になったら戻せない（子は親にたのむ）。戻すと2人の画面に「〇〇が1手戻った」と出す（16i-clock.js の undoCut）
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
/* 相手から来た文字：タグや属性に入り込めない形にしてから使う（全角に置きかえる） */
const onStr = s => s.replace(/[<>"`]/g, c => ({ '<': '＜', '>': '＞', '"': '＂', '`': '｀' })[c]);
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
    if (typeof v === 'string') return onStr(v);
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
const ON_VER = 6; /* やりとりの形の版（親と子でちがえばつながない） */
/* 持ち時間：試合全体25分（1手の時間は 16i-clock.js の ON_TURN_MS。親の端末の時計で数え、時間切れの手はCPUと同じ考え方で自動で選ぶ） */
const ON_GAME_MS = 25 * 60 * 1000;
/* 切断：ON_QUIET_MS なにも届かなければ「相手の通信が切れた」とみなし、ON_BACK_MS まで戻るのを待つ */
const ON_QUIET_MS = 8 * 1000,
  ON_BACK_MS = 3 * 60 * 1000;
const ON_ACTS = new Set(['servechoice', 'mull', 'choose', 'appear', 'noappear', 'event', 'hskill', 'tskill', 'pass', 'lost']);
const ON_MANUAL = new Set(['off+', 'off-', 'def+', 'def-', 'inc+', 'inc-', 'draw', 'salv']);
const Online = (() => {
  /* S：いまのルーム { role: 'host'|'child', code, topic, rt, phase: 'wait'|'join'|'play'|'end', last, ... } */
  let S = null,
    timer = null,
    seq = Date.now() /* 親がアプリを開き直しても、前より大きい番号から始まるように */,
    sendT = null,
    lastN = 0,
    errMsg = '',
    remoteNow = 0;
  const waits = new Map(); /* 親：子の返事を待っている選択 id → { items, min, max, mode, back, res } */
  let childQ = Promise.resolve(); /* 子：選ぶ画面は1つずつ出す */

  const active = () => !!S && S.phase !== 'end';
  const send = o => (S && S.rt ? S.rt.send(o) : false);
  const myName = () => {
    const v = (($('#sn0') && $('#sn0').value) || '').trim();
    return (v || (typeof ME !== 'undefined' && ME && (ME.display_name || ME.login_id)) || 'あなた').slice(0, 12);
  };
  const cleanName = (v, d) => {
    const s = String(v || '')
      .replace(/[\u0000-\u001f\u007f<>"`]/g, '')
      .trim()
      .slice(0, 12);
    return s || d;
  };
  const setErr = m => {
    errMsg = m || '';
    onlineSetup();
  };

  /* ---- つなぐ・切る ---- */
  const connect = topic => {
    const s = S;
    return RT.open(topic, { msg: m => S === s && onMsg(m), down: () => S === s && relink() });
  };
  const played = () => !!G && !!G.online && !G.over && !G.online.ended;
  /* 対戦中にどちらかの通信が切れているか（この間は持ち時間を止める） */
  const paused = () => !!S && S.phase === 'play' && (S.net === 're' || S.away) && (!G || !G.online || played());
  let wake = null; /* つなぎ直しの待ち時間を切り上げる */
  /* 自分の通信が切れた：つながるまで繰り返す */
  async function relink() {
    const s = S;
    if (!s || s.phase === 'end' || s.net === 're') return;
    if (s.rt) s.rt.close();
    s.rt = null;
    s.net = 're';
    netBar();
    for (let n = 0, denied = 0; S === s && s.phase !== 'end'; n++) {
      try {
        const rt = await connect(s.topic);
        if (S !== s || s.phase === 'end') return rt.close();
        s.rt = rt;
        s.net = 'ok';
        s.quiet = 0;
        if (s.phase === 'join') sendHello();
        else if (s.phase === 'play') {
          send({ t: 'back' });
          if (s.role === 'host') resend();
        }
        if (s.phase !== 'play' || !s.away) s.out = 0;
        netBar();
        return onlineSetup();
      } catch (e) {
        if (S !== s || s.phase === 'end') return;
        /* 何度も断られる時は、ルームがもうない（相手が待つのをやめた・退出した） */
        if (e && e.denied && ++denied >= 4) return end(s.phase === 'play' ? 'ルームがなくなったため、対戦は終わりました' : 'ルームがなくなりました');
      }
      await new Promise(r => {
        const t = setTimeout(r, Math.min(5000, 700 * 2 ** n));
        wake = () => {
          clearTimeout(t);
          r();
        };
      });
      wake = null;
    }
  }
  /* アプリに戻ってきた時・電波が戻った時は、すぐに確かめる */
  function recheck() {
    if (!active()) return;
    if (S.net === 're') wake && wake();
    else if (S.rt) S.rt.check();
  }
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && recheck());
  window.addEventListener('online', recheck);
  window.addEventListener('pageshow', e => e.persisted && recheck());

  /* ---- 通信が切れている間のお知らせ（画面の上に出す） ---- */
  let barAsk = 0;
  function netBar() {
    let el = document.getElementById('netbar');
    if (!paused()) {
      if (el) el.remove();
      barAsk = 0;
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'netbar';
      el.setAttribute('role', 'status');
      const t = document.createElement('div'),
        b = document.createElement('button');
      b.type = 'button';
      /* 押しまちがいを防ぐため、2回押したら退出する */
      b.onclick = () => {
        if (Date.now() - barAsk > 4000) {
          barAsk = Date.now();
          return netBar();
        }
        leave();
        if (played()) G.online.ended = 'あなたが退出しました';
        view === 'game' ? renderGame() : view === 'play' && renderSetup();
      };
      el.append(t, b);
      document.body.appendChild(el);
    }
    const left = Math.max(0, Math.ceil((ON_BACK_MS - (S.out || 0)) / 1000)),
      tx = S.net === 're' ? '通信が切れました。つなぎ直しています…' : `${S.peer || '相手'} さんの通信が切れました。戻るのを待っています…`;
    const put = (n, v) => n.textContent !== v && (n.textContent = v);
    put(el.firstChild, `${tx}（あと ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}・持ち時間は止まっています）`);
    put(el.lastChild, Date.now() - barAsk < 4000 ? '本当に退出する' : '退出する');
  }

  /* ---- 開き直した時に戻れるように、この端末に控えておく ----
   * ルームの情報は localStorage、親の盤面は IndexedDB（カードの重なりなどをそのままの形で残せる） */
  const SK = 'vbsim.online';
  let odb = null;
  const gdb = () =>
    (odb =
      odb ||
      new Promise((res, rej) => {
        const q = indexedDB.open(CFG.ns + 'online', 1);
        q.onupgradeneeded = () => q.result.createObjectStore('g');
        q.onsuccess = () => res(q.result);
        q.onerror = () => rej(q.error);
      }));
  const uid = () => (SB.session && SB.session.uid) || '';
  function save(closed) {
    if (!S || (S.phase !== 'wait' && S.phase !== 'play') || (S.phase === 'play' && G && !played())) return;
    store.set(SK, {
      uid: uid(),
      role: S.role,
      phase: S.phase,
      code: S.code,
      topic: S.topic,
      name: S.name,
      peer: S.peer || '',
      deck: S.phase === 'wait' ? S.deck : null,
      play: PLAY && PLAY.mode === 'online' && !PLAY.done ? PLAY.id : null,
      at: Date.now(),
      closed: !!closed,
    });
  }
  /* 親の盤面：スキルの途中でない、手を待っている時の形だけを残す（途中で閉じた時は、その手の前に戻る） */
  function saveG() {
    if (!S || S.role !== 'host' || S.phase !== 'play' || !played() || !G.wait || G.busy || G.picking || waits.size) return;
    let o;
    try {
      const now = Date.now();
      o = structuredClone({ topic: S.topic, g: { ...G, online: null, sel: [] }, uidc, gl: gameEnd - now, tl: turnEnd - now });
    } catch (e) {
      return;
    }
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
  function forget() {
    if (!store.get(SK, null)) return;
    store.set(SK, null);
    gdb()
      .then(d => d.transaction('g', 'readwrite').objectStore('g').clear())
      .catch(() => {});
  }
  /* アプリを開いた時：とちゅうの対戦（待っているルーム）があれば戻る */
  async function resume() {
    const m = store.get(SK, null);
    if (!m || CFG.app === 'admin' || S) return;
    const okm =
      m.uid === uid() &&
      (m.role === 'host' || m.role === 'child') &&
      (m.phase === 'play' || (m.phase === 'wait' && m.role === 'host' && m.deck && m.deck.cards)) &&
      /^babo-room:[0-9a-f-]{36}$/.test(m.topic) &&
      Date.now() - m.at < (m.phase === 'play' ? 10 : 30) * 60 * 1000;
    if (!okm) return forget();
    /* ほかのタブで対戦中かもしれない時は、少し待って確かめる（動いていれば2秒ごとに at が新しくなる） */
    if (!m.closed && Date.now() - m.at < 6000) {
      await new Promise(r => setTimeout(r, 5000));
      const n = store.get(SK, null);
      if (!n || n.at !== m.at || active() || view === 'game') return;
    }
    let sv = null;
    if (m.role === 'host' && m.phase === 'play') {
      sv = await loadG().catch(() => null);
      if (!sv || sv.topic !== m.topic || !sv.g || !sv.g.wait) return forget();
    }
    if (active()) return;
    S = { role: m.role, phase: m.phase, code: m.code, topic: m.topic, name: m.name, peer: m.peer, deck: m.deck, net: 'ok', quiet: 0, out: 0 };
    const md = document.querySelector('[name=mode][value=online]');
    if (md) md.checked = true;
    if (m.phase === 'play') {
      lastN = 0;
      /* 相手の様子がわかるまでは、持ち時間を止めておく */
      S.away = true;
      PLAY = typeof m.play === 'string' ? { id: m.play, mode: 'online', done: false } : null;
    }
    if (sv) {
      G = sv.g;
      G.online = { role: 'host', me: 0 };
      G.busy = G.picking = false;
      uidc = sv.uidc;
      HIST = [];
      gameEnd = Date.now() + sv.gl;
      turnEnd = Date.now() + Math.max(5000, sv.tl);
      turnSig = waitSig();
    }
    startTimer();
    relink();
    if (sv) {
      show('game');
      toast('とちゅうの対戦に戻りました');
    } else renderSetup();
  }
  /* ---- 持ち時間 ----
   * 親：gameEnd（試合の終わる時刻）と turnAt（いまの手が始まった時刻）を持ち、時間切れを判定する
   * 子：親から届いた「残り」を自分の時計に置きかえて表示する */
  let gameEnd = 0,
    turnEnd = 0,
    turnSig = '',
    tick = 0;
  function clockReset() {
    gameEnd = Date.now() + ON_GAME_MS;
    turnEnd = Date.now() + ON_TURN_MS;
    turnSig = '';
  }
  const waitSig = () => (G.wait ? `${G.wait.who}|${G.wait.kind}|${G.wait.area || ''}|${G.log.length}` : '');
  function hostClock() {
    if (!G || !G.online || G.online.role !== 'host' || G.over || G.online.ended || paused()) return;
    const now = Date.now();
    if (now >= gameEnd) return timeUp();
    const w = G.wait;
    /* スキルの処理中・選ぶ画面の間は、手の時計を止める（選ぶ画面にはそれぞれ時計がある） */
    if (!w || G.busy || G.picking) {
      turnSig = '';
      turnEnd = now + ON_TURN_MS;
      return;
    }
    const sig = waitSig();
    if (sig !== turnSig) {
      turnSig = sig;
      turnEnd = now + ON_TURN_MS;
      sendState();
      return;
    }
    if (now < turnEnd) return;
    /* 時間切れ：CPUならこうする、という手で進める */
    const m = cpuWould();
    log(`時間切れ：${G.p[w.who].name} の手を自動で選びました`, 1);
    if (m) act(m[0], m[1]);
    turnSig = '';
    turnEnd = Date.now() + ON_TURN_MS;
    if (view === 'game') renderGame();
    sendState();
  }
  /* 25分たった：取った点が多い方の勝ち。同じなら、セットに残っているカードが多い方。それも同じなら引き分け */
  function timeUp() {
    const [a, b] = G.p,
      sc = p => p.taken * 1000 + (p.set ? p.set.length : 0);
    const d = sc(a) - sc(b);
    G.wait = null;
    if (d === 0) {
      log('25分たちました。引き分けです', 1);
      G.online.ended = '時間切れ（25分）：引き分け';
      G.over = null;
    } else {
      const win = d > 0 ? 0 : 1;
      G.over = { winner: win, why: '時間切れ（25分）' };
      log(`25分たちました。${G.p[win].name} の勝ち（取った点 ${a.taken}−${b.taken}）`, 1);
    }
    if (view === 'game') renderGame();
    sendState();
    if (G.online.ended) send({ t: 'draw' });
  }
  /* ---- 選ぶ画面の持ち時間（通信が切れている間は止まる）。時間切れで cb を呼ぶ。返り値は時計を止める関数 ---- */
  let pk = null;
  function pickClock(cb) {
    const me = (pk = { left: ON_TURN_MS, cb });
    return () => {
      if (pk === me) pk = null;
    };
  }
  /* 画面の時計（0.25秒ごと。描くのは 16i-clock.js） */
  function paint() {
    const now = Date.now(),
      stop = paused(),
      busy = !G || G.busy || G.picking || !G.wait;
    clockPaint({ stop, busy, mine: !busy && !!G.online && G.wait.who === G.online.me, turn: turnEnd - now, game: gameEnd - now });
    if (pk) clockPick(pk.left, stop);
  }
  let lastTick = Date.now();
  setInterval(() => {
    const now = Date.now(),
      dt = now - lastTick,
      slept = dt > 5000; /* アプリが裏にいて止まっていた */
    lastTick = now;
    if (S && S.phase === 'play') {
      if (slept) recheck();
      if (slept || paused()) {
        gameEnd += dt;
        turnEnd += dt;
      } else {
        for (const [id, w] of waits)
          if (!w.view && (w.left -= dt) <= 0) {
            waits.delete(id);
            log(`時間切れ：${G.p[w.who].name} の選択を自動で決めました`, 1);
            send({ t: 'pickoff', id });
            w.res(null);
          }
      }
      if (!slept) {
        S.quiet += dt;
        if (!S.away && S.quiet > ON_QUIET_MS) S.away = true;
        /* 相手が静かな時は、自分の通信が切れていないかも確かめる */
        if (S.away && S.rt) S.rt.check();
        S.out = S.net === 're' || S.away ? S.out + dt : 0;
        if (S.out >= ON_BACK_MS) {
          send({ t: 'bye', lost: 1 });
          end(S.net === 're' ? '通信が戻らなかったため、対戦は終わりました' : '相手の通信が戻らなかったため、対戦は終わりました');
        }
      }
      netBar();
    }
    if (pk && !slept && !paused() && (pk.left -= dt) <= 0) {
      const cb = pk.cb;
      pk = null;
      cb();
    }
    paint();
  }, 250);

  function startTimer() {
    clearInterval(timer);
    timer = setInterval(() => {
      if (!S || S.phase === 'end') return;
      if (S.phase === 'play' && S.role === 'host') hostClock();
      if (++tick % 2) return;
      if (S.phase === 'play') send({ t: 'ping' });
      save();
      if (S.phase === 'join' && Date.now() - S.since > 20000) {
        leave();
        setErr('ルームの相手が見つかりませんでした。ルームIDを確かめてください');
      }
      /* 子：はじめの挨拶は、親から返事が来るまで送りなおす */
      if (S.phase === 'join') sendHello();
    }, 1000);
  }
  function cleanup() {
    clearInterval(timer);
    clearTimeout(sendT);
    timer = sendT = null;
    if (S && S.rt) S.rt.close();
    if (S && S.topic) SB.rpc('close_room', { p_topic: S.topic }).catch(() => {});
    const ws = [...waits.values()];
    waits.clear();
    for (const w of ws) w.res(null);
    done.clear();
    forget();
    if (wake) wake();
    netBar();
    /* 選ぶ画面を開いたままなら閉じる */
    if (pk) {
      const cb = pk.cb;
      pk = null;
      cb();
    }
  }
  /* 対戦の終わり（切断・相手の退出）。すでに勝ち負けがついていれば、そのまま */
  function end(why) {
    if (!S || S.phase === 'end') return;
    const wasPlay = S.phase === 'play';
    S.phase = 'end';
    cleanup();
    if (wasPlay && G && G.online && !G.over) {
      G.online.ended = why;
      G.hideWin = false;
      if (view === 'game') renderGame();
      else toast(why);
    } else if (!wasPlay || !G || !G.online) setErr(why);
    onlineSetup();
  }
  /* 自分からルームを出る */
  function leave() {
    if (!S) return;
    if (S.phase !== 'end') send({ t: 'bye' });
    S.phase = 'end';
    cleanup();
    S = null;
    onlineSetup();
  }
  /* アプリを閉じた・読み込み直した：対戦の途中なら、開き直して戻れるようにしておく */
  window.addEventListener('pagehide', () => {
    if (!active()) return;
    if (S.phase === 'wait' || (S.phase === 'play' && (!G || !G.online || played()))) {
      save(true);
      send({ t: 'away' });
    } else send({ t: 'bye' });
  });

  /* 対戦に使う自分のデッキ（選んでいない・構築条件を満たさない時はお知らせして null） */
  function myDeck() {
    const d = pickDeck($('#sd0').value, false);
    if (!d) return void setErr('デッキを選んでください');
    if (deckCheck(d).errs.length) return void setErr('構築条件を満たしていません：' + deckCheck(d).errs.join('、'));
    setErr('');
    /* ボタンを押した時のデッキの写しを使う（待っている間に選び直したり編集したりしても変わらない） */
    return JSON.parse(JSON.stringify(d));
  }
  /* ---- 親：ルームを作る ---- */
  async function create() {
    if (active()) return;
    const d = myDeck();
    if (!d) return;
    S = { role: 'host', phase: 'creating', deck: d, name: myName(), net: 'ok', quiet: 0, out: 0 };
    onlineSetup();
    try {
      const r = await SB.rpc('create_room', {});
      const row = Array.isArray(r) ? r[0] : r;
      if (!row || !/^[A-HJ-NP-Z2-9]{6}$/.test(row.code) || !/^babo-room:[0-9a-f-]{36}$/.test(row.topic)) throw new Error('bad');
      if (!S || S.phase !== 'creating') return;
      S.code = row.code;
      S.topic = row.topic;
      S.rt = await connect(row.topic);
      if (!S || S.phase !== 'creating') return void (S && S.rt && S.rt.close());
      S.phase = 'wait';
      save();
      startTimer();
      onlineSetup();
    } catch (e) {
      if (S) {
        if (S.rt) S.rt.close();
        S = null;
      }
      setErr(e && e.code === 'offline' ? '通信できません。電波のよいところでもう一度試してください' : 'ルームを作れませんでした');
    }
  }
  /* ---- 子：ルームに参加する ---- */
  async function join() {
    if (active()) return;
    const code = onCodeNorm($('#oncode').value || '');
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) return setErr('ルームIDは6文字です（英大文字と数字）');
    const d = myDeck();
    if (!d) return;
    S = { role: 'child', phase: 'creating', deck: d, name: myName(), code, net: 'ok', quiet: 0, out: 0, since: Date.now() };
    onlineSetup();
    try {
      const topic = await SB.rpc('join_room', { p_code: code });
      if (typeof topic !== 'string' || !/^babo-room:[0-9a-f-]{36}$/.test(topic)) throw new Error('bad');
      if (!S || S.phase !== 'creating') return;
      S.topic = topic;
      S.rt = await connect(topic);
      if (!S || S.phase !== 'creating') return void (S && S.rt && S.rt.close());
      S.phase = 'join';
      S.since = Date.now();
      lastN = 0;
      startTimer();
      sendHello();
      onlineSetup();
    } catch (e) {
      if (S) {
        if (S.rt) S.rt.close();
        S = null;
      }
      const m = String((e && e.message) || '');
      setErr(
        e && e.code === 'offline'
          ? '通信できません。電波のよいところでもう一度試してください'
          : /own room/.test(m)
            ? '自分で作ったルームには参加できません'
            : /full/.test(m)
              ? 'このルームはもう対戦相手が決まっています'
              : /not found/.test(m)
                ? 'ルームが見つかりません（IDがちがうか、作ってから30分たっています）'
                : 'ルームに参加できませんでした',
      );
    }
  }
  function sendHello() {
    if (!S || S.role !== 'child') return;
    const d = S.deck;
    send({ t: 'hello', v: ON_VER, mv: (MASTER && MASTER.version) || 0, name: S.name, deck: { name: String(d.name || '').slice(0, 40), cards: { ...d.cards } } });
  }

  /* ---- 届いたもの ---- */
  function onMsg(m) {
    if (!S || S.phase === 'end' || typeof m.t !== 'string') return;
    /* 相手がアプリを閉じた（開き直すかもしれないので待つ） */
    if (m.t === 'away') {
      if (S.phase === 'play') S.away = true;
      return netBar();
    }
    S.quiet = 0;
    if (S.away) {
      S.away = false;
      S.out = 0;
      if (S.role === 'host' && m.t !== 'bye' && m.t !== 'back') resend();
      netBar();
      if (played() && m.t !== 'bye') toast('通信が戻りました');
    }
    if (m.t === 'ping') return;
    if (m.t === 'back') return S.role === 'host' ? resend() : undefined;
    if (m.t === 'bye') {
      /* 親：対戦が始まる前に子が抜けた時は、そのまま次の相手を待つ */
      if (S.role === 'host' && S.phase === 'wait') return;
      return end(S.phase !== 'play' ? '相手がルームを閉じました' : m.lost ? '通信が戻らなかったため、対戦は終わりました' : '相手が退出しました');
    }
    if (S.role === 'host') return hostMsg(m);
    return childMsg(m);
  }

  /* ===== 親 ===== */
  function hostMsg(m) {
    if (m.t === 'hello') {
      if (S.phase === 'play' && G && G.online && m.v === ON_VER) {
        /* はじめの返事が届いていなかった・ルームIDを入れ直して戻ってきた */
        send({ t: 'start' });
        return resend();
      }
      if (S.phase !== 'wait') return;
      if (m.v !== ON_VER) return send({ t: 'reject', why: 'アプリの版がちがいます。2人ともアプリを開き直してください' });
      if (m.mv !== ((MASTER && MASTER.version) || 0)) return send({ t: 'reject', why: 'カード情報の版がちがいます。2人ともアプリを開き直してください' });
      const d = peerDeck(m.deck);
      if (!d) return send({ t: 'reject', why: 'デッキを読み取れませんでした' });
      if (deckCheck(d).errs.length) return send({ t: 'reject', why: '構築条件を満たしていないデッキです：' + deckCheck(d).errs.join('、') });
      S.peer = cleanName(m.name, '相手');
      toast(`${S.peer} さんが参加しました`);
      S.phase = 'play';
      startGame(S.deck, d, 'online', [S.name, S.peer]);
      G.online = { role: 'host', me: 0 };
      playStart('online');
      clockReset();
      send({ t: 'start' });
      show('game');
      sendState();
      return;
    }
    if (S.phase !== 'play' || !G || !G.online) return;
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
    return { name: cleanName(String(x.name || '').slice(0, 40), 'デッキ').slice(0, 40), cards };
  }
  function cleanArg(a, v) {
    const ints = (x, n) => (Array.isArray(x) ? x.filter(Number.isInteger).slice(0, n) : []);
    if (a === 'servechoice') return !!v;
    if (a === 'mull') return ints(v, 10);
    if (a === 'appear') return ints(v, 3);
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
  /* 戻せるのは1手だけ：いまも自分の番で、同じターンの中で、あとに相手が動いていない時。戻したら、次の手を選ぶまで戻せない（控えを空にする） */
  const undoAt = who => {
    if (!played() || !G.wait || G.wait.who !== who || G.busy || G.picking || waits.size) return -1;
    const i = HIST.length - 1,
      h = HIST[i];
    return h && h.wait && h.wait.who === who && h.setNo === G.setNo && h.turnNo === G.turnNo ? i : -1;
  };
  const canUndo = () => !!S && S.phase === 'play' && played() && !paused() && (S.role === 'host' ? undoAt(0) >= 0 : !!G.online.un && !G.busy);
  function undoOf(who) {
    const i = undoAt(who);
    if (i < 0) return;
    const nm = G.p[who].name,
      o = G.online,
      { hide, peek, showLog } = G;
    G = HIST[i];
    HIST = [];
    Object.assign(G, { online: o, sel: [], busy: false, picking: false, hide, peek, showLog });
    G.log.push({ t: `— ${nm} が1手戻しました —`, s: false });
    undoN = ++seq;
    turnSig = '';
    turnEnd = Date.now() + ON_TURN_MS;
    send({ t: 'undid', p: who });
    if (view === 'game') renderGame();
    undoCut(nm);
    sendState();
  }
  /* 押した時。子は、返事が来るまで続けて押せない */
  function askUndo() {
    if (!canUndo()) return;
    if (S.role === 'host') return undoOf(0);
    if (!send({ t: 'undo', n: lastN })) return toast('通信が戻るまで待ってください');
    G.online.un = 0;
    renderGame();
  }
  /* つながり直した時：いまの盤面と、返事を待っている選択を送り直す */
  function resend() {
    if (!S || S.role !== 'host' || S.phase !== 'play' || !G || !G.online) return;
    sendState();
    for (const w of waits.values()) send(w.msg);
    if (G.online.ended) send({ t: 'draw' });
  }
  /* 盤面を送る（描きなおしのたびに呼ばれるので、少しまとめて送る） */
  function queueState() {
    if (!S || S.role !== 'host' || S.phase !== 'play' || (typeof SIM !== 'undefined' && SIM)) return;
    if (!sendT) sendT = setTimeout(sendState, 100);
  }
  function sendState() {
    clearTimeout(sendT);
    sendT = null;
    if (!S || S.role !== 'host' || S.phase !== 'play' || !G || !G.online) return;
    try {
      const now = Date.now();
      send({ t: 'state', n: ++seq, s: onEncode(), un: +(undoAt(1) >= 0), ck: { g: Math.max(0, gameEnd - now), t: Math.max(0, turnEnd - now) } });
      if (played()) saveG();
      else forget();
    } catch (e) {
      console.error(e);
    }
  }
  /* 親から子への知らせ（トースト）：子の操作を処理している時と、子の番の時 */
  function fwdToast(m) {
    if (!S || S.role !== 'host' || S.phase !== 'play') return;
    if (remoteNow || (G && G.wait && G.wait.who === 1)) send({ t: 'toast', m: String(m).slice(0, 200) });
  }
  /* 子に選んでもらう */
  function remotePick(who, title, items, min, max, mode) {
    return new Promise(res => {
      const id = ++seq;
      const mo = typeof mode === 'object' && mode ? mode : {};
      const lite = { uniq: mode === 'uniq' || !!mo.uniq, back: !!mo.back, order: !!mo.order, sort: !!mo.sort };
      const msg = { t: 'pick', id, title: String(title).slice(0, 300), min, max, mode: lite, items: items.map(serItem) };
      /* 相手が選ばないまま時間が過ぎたら、CPUと同じ考え方で選ぶ（相手の端末も時間切れで自動で選ぶので、少し長めに待つ） */
      waits.set(id, { who, msg, left: ON_TURN_MS + 3000, items, min, max, back: lite.back, res: v => res(v == null ? cpuPickVals(items, min, max, mode) : v) });
      sendState();
      send(msg);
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
      const id = ++seq;
      const msg = { t: 'view', id, title: String(title).slice(0, 300), btn: String(btn || 'OK').slice(0, 20), cards: list.map(i => ({ u: i.u, cid: i.c.id, n: i.c.name })) };
      waits.set(id, { view: true, msg, res });
      sendState();
      send(msg);
    });
  }

  /* ===== 子 ===== */
  /* 受け取った選択：id → 送った返事（まだ選んでいない間は null）。同じものがもう一度届いたら、返事だけ送り直す */
  const done = new Map();
  let picking = 0; /* いま選んでいる選択の id */
  function childMsg(m) {
    if (m.t === 'reject') {
      const why = typeof m.why === 'string' ? m.why.slice(0, 200) : 'ルームに入れませんでした';
      leave();
      return setErr(why);
    }
    if (m.t === 'start' || m.t === 'state') {
      if (S.phase === 'join') {
        S.phase = 'play';
        toast('対戦を始めます');
        playStart('online');
        save();
      }
      if (m.t === 'state') {
        gotState(m);
        /* 親から届いた残り時間を、この端末の時計に置きかえる */
        if (m.ck && Number.isFinite(m.ck.g) && Number.isFinite(m.ck.t)) {
          gameEnd = Date.now() + Math.min(ON_GAME_MS, Math.max(0, m.ck.g));
          turnEnd = Date.now() + Math.min(ON_TURN_MS, Math.max(0, m.ck.t));
        }
      }
      return;
    }
    if (S.phase !== 'play') return;
    if (m.t === 'undid') {
      if (G && G.online && (m.p === 0 || m.p === 1)) undoCut(G.p[m.p].name);
      return;
    }
    if (m.t === 'toast' && typeof m.m === 'string') return toast(m.m.slice(0, 200));
    if (m.t === 'draw' && G && G.online) {
      G.online.ended = '時間切れ（25分）：引き分け';
      if (view === 'game') renderGame();
      return;
    }
    if (m.t === 'fx' && m.k === 'lost' && (m.ix === 0 || m.ix === 1)) return void lostFlash(m.ix);
    if (m.t === 'pickoff') {
      /* 時間切れで親が決めた：開いている選ぶ画面を閉じる */
      if (done.get(m.id) === null) done.set(m.id, { t: 'ping' });
      if (picking && picking === m.id && pk) {
        const cb = pk.cb;
        pk = null;
        cb();
      }
      return;
    }
    const isPick = m.t === 'pick' && Array.isArray(m.items);
    if (Number.isInteger(m.id) && (isPick || (m.t === 'view' && Array.isArray(m.cards)))) {
      if (done.has(m.id)) return void (done.get(m.id) && send(done.get(m.id)));
      done.set(m.id, null);
      childQ = childQ.then(() => (done.get(m.id) === null ? (isPick ? childPick(m) : childView(m)) : 0)).catch(e => console.error(e));
    }
  }
  function gotState(m) {
    if (!Number.isInteger(m.n) || m.n <= lastN) return;
    const g = onDecode(m.s);
    if (!g) return;
    lastN = m.n;
    const old = G;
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
    S.peer = g.p[0].name;
    if (g.over) forget();
    if (view === 'game') renderGame();
    else if (old == null || !old.online) show('game');
    else if (view === 'play') renderSetup();
  }
  const cardOf = (cid, nm) => {
    const b = typeof cid === 'string' ? card(cid) : null;
    return { ...(b ? JSON.parse(JSON.stringify(b)) : HIDDEN_C), name: onStr(String(nm || (b && b.name) || '？')).slice(0, 60) };
  };
  const instOf = (u, cid, nm) => {
    const i = G && typeof u === 'number' ? findU(u) : null;
    return i && !i.hid && i.c.id === cid ? i : { u: typeof u === 'number' ? u : -1, c: cardOf(cid, nm), m: {}, fx: {} };
  };
  async function childPick(m) {
    if (!S || S.phase !== 'play' || !G) return;
    const items = m.items.slice(0, 200).map((o, n) => {
      o = o && typeof o === 'object' ? o : {};
      const s = v => (v == null ? undefined : onStr(String(v)).slice(0, 300));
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
    send(o);
  }
  async function childView(m) {
    if (!S || S.phase !== 'play' || !G) return;
    const list = m.cards.slice(0, 60).map(o => instOf(o && o.u, o && o.cid, o && o.n));
    openDlg(
      `<h3>${esc(String(m.title || ''))}</h3><div class="pick">${list.map(i => `<div class="pkrow">${pkHTML(i)}</div>`).join('')}</div><button value="x" class="pri">${esc(String(m.btn || 'OK'))}</button>`,
    );
    await new Promise(r => dlg.addEventListener('close', r, { once: true }));
    answer(m.id, { t: 'viewed', id: m.id });
  }
  /* 子：自分の手を親に送る（結果の盤面が届くまで「処理中」にする） */
  function sendAct(list) {
    if (!onlineChild() || !S || S.phase !== 'play') return;
    const w = G.wait;
    if (!w || w.who !== G.online.me || G.busy || G.over) return;
    if (paused() || !send({ t: 'act', list })) return toast('通信が戻るまで待ってください');
    G.busy = true;
    renderGame();
  }

  return {
    active,
    send,
    sendAct,
    canUndo,
    undo: askUndo,
    create,
    join,
    leave,
    queueState,
    fwdToast,
    remotePick,
    remoteView,
    pendSel: null,
    resume,
    paint,
    pickClock,
    /* 画面用 */
    get state() {
      return S;
    },
    get err() {
      return errMsg;
    },
    clearErr() {
      errMsg = '';
    },
  };
})();

/* ---- ルームの画面（16h-room.js）に渡すもの ---- */
const ON_WHAT = 'デッキ',
  ON_NOTE = 'ほかのアプリに切りかえても、戻ればそのまま待てます。',
  onLock = S => deckLock(S); /* 16b-deck-lock.js */
function onLeft() {
  G.online.ended = 'あなたが退出しました';
}
