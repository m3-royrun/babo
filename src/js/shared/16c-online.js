/* バボカ!!BREAK 対戦シミュレーター — 16c-online.js
 * オンライン対戦：親が「ルームを作成」してルームIDを伝え、子が「ルームに参加」でIDを入れてつながる
 *   ・ゲームを進めるのは親の端末だけ（シャッフルも親）。子は自分の手を親に送り、親から届いた盤面を表示する
 *   ・子に送る盤面では、親の手札・デッキ・セットカードと、子自身のデッキ・セットカードを裏向き（枚数だけ）にする
 *   ・スキルの途中で子が選ぶ時は、親が子の端末に選ぶ画面を出してもらう（pick → remotePick）
 *   ・通信が切れたら自動でつなぎ直し、つながったら親がいまの盤面を送り直す（その間、持ち時間は止まる）。
 *     3分たっても戻らない／相手が退出した時は、その対戦は終わり
 *   ・アプリを開き直した時も同じ対戦に戻る：どちらの端末もルームの情報を、親の端末は盤面も、その端末の中にだけ控えておく
 *   ・オンライン対戦の対戦記録は残さない。一手戻しもない
 * やりとりは Supabase Realtime の Broadcast（非公開チャンネル。そのルームの2人だけが入れる）で行い、サーバーには残さない。
 * 相手から届いたものは「データ」：形を確かめ、画面に出す文字は esc() を通す（HTML は受け取らない）
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* オンライン対戦の子の端末か（子は手を親に送るだけで、ゲームは進めない） */
const onlineChild = () => !!(G && G.online && G.online.role === 'child');
/* who がこの端末で操作しない側（オンライン対戦の相手）か */
const onlineRemote = who => !!(G && G.online && who !== G.online.me);

/* ========== Realtime（Phoenix の WebSocket を fetch 版の SB と同じく、ライブラリなしで） ========== */
const RT = (() => {
  function open(topic, on) {
    const T = 'realtime:' + topic;
    const url =
      CFG.url.replace(/\/+$/, '').replace(/^https:/, 'wss:') +
      '/realtime/v1/websocket?apikey=' +
      encodeURIComponent(CFG.key) +
      '&vsn=1.0.0';
    let ws = null,
      ref = 0,
      joinRef = null,
      hb = null,
      tk = null,
      ck = null,
      wait = false,
      up = false,
      gone = false;
    const raw = o => {
      if (ws && ws.readyState === 1) ws.send(JSON.stringify(o));
    };
    const stop = () => {
      clearInterval(hb);
      clearInterval(tk);
      clearTimeout(ck);
      ck = null;
      if (ws) {
        ws.onclose = ws.onmessage = ws.onerror = null;
        try {
          ws.close();
        } catch (e) {}
      }
    };
    const api = {
      send(obj) {
        if (!up) return false;
        raw({ topic: T, event: 'broadcast', payload: { type: 'broadcast', event: 'm', payload: obj }, ref: String(++ref), join_ref: joinRef });
        return true;
      },
      close() {
        gone = true;
        up = false;
        stop();
      },
      /* 本当につながっているか、すぐに確かめる（4秒返事がなければ切れたとみなす） */
      check: () => {},
    };
    return new Promise((res, rej) => {
      const fail = (why, denied) => {
        if (gone) return;
        gone = true;
        const was = up;
        up = false;
        stop();
        if (was) on.down(why);
        else rej(Object.assign(new Error(why), { denied: !!denied }));
      };
      const beat = () => {
        wait = true;
        raw({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++ref) });
      };
      api.check = () => {
        if (gone || !up || ck) return;
        beat();
        ck = setTimeout(() => {
          ck = null;
          if (wait) fail('通信が切れました');
        }, 4000);
      };
      /* つながるまでの時間切れ */
      setTimeout(() => {
        if (!up) fail('通信できません');
      }, 12000);
      SB.token()
        .then(tok => {
          if (gone) return;
          if (!tok) return fail('ログインし直してください');
          try {
            ws = new WebSocket(url);
          } catch (e) {
            return fail('通信できません');
          }
          ws.onopen = () => {
            joinRef = String(++ref);
            raw({
              topic: T,
              event: 'phx_join',
              payload: {
                config: { broadcast: { self: false, ack: false }, presence: { key: '', enabled: false }, postgres_changes: [], private: true },
                access_token: tok,
              },
              ref: joinRef,
              join_ref: joinRef,
            });
            /* 前の確認に返事がないままなら、切れている */
            hb = setInterval(() => (wait ? fail('通信が切れました') : beat()), 25000);
            /* トークンの期限が切れる前に、新しいトークンを渡す */
            tk = setInterval(async () => {
              try {
                const t = await SB.token();
                if (t) raw({ topic: T, event: 'access_token', payload: { access_token: t }, ref: String(++ref), join_ref: joinRef });
              } catch (e) {}
            }, 4 * 60 * 1000);
          };
          ws.onmessage = e => {
            wait = false;
            let m;
            try {
              m = JSON.parse(e.data);
            } catch (x) {
              return;
            }
            if (!m || m.topic !== T) return;
            if (m.event === 'phx_reply' && m.ref === joinRef) {
              if (m.payload && m.payload.status === 'ok') {
                up = true;
                res(api);
              } else fail('ルームに入れませんでした', true);
              return;
            }
            if (m.event === 'broadcast' && m.payload && m.payload.event === 'm' && m.payload.payload && typeof m.payload.payload === 'object')
              return on.msg(m.payload.payload);
            if (m.event === 'phx_error' || m.event === 'phx_close') return fail('通信が切れました');
            if (m.event === 'system' && m.payload && m.payload.status === 'error') return fail('通信が切れました');
          };
          ws.onerror = () => fail('通信できません');
          ws.onclose = () => fail('通信が切れました');
        })
        .catch(() => fail('通信できません'));
    });
  }
  return { open };
})();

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
const ON_VER = 3; /* やりとりの形の版（親と子でちがえばつながない） */
/* 持ち時間：試合全体25分・1手30秒（親の端末の時計で数える。時間切れの手はCPUと同じ考え方で自動で選ぶ） */
const ON_GAME_MS = 25 * 60 * 1000,
  ON_TURN_MS = 30 * 1000;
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
    /* スキルの処理中・選ぶ画面の間は、手の時計を止める（選ぶ画面にはそれぞれ30秒の時計がある） */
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
      G.over = { winner: win };
      log(`25分たちました。${G.p[win].name} の勝ち（取った点 ${a.taken}−${b.taken}）`, 1);
    }
    if (view === 'game') renderGame();
    sendState();
    if (G.online.ended) send({ t: 'draw' });
  }
  /* ---- 選ぶ画面の30秒（通信が切れている間は止まる）。時間切れで cb を呼ぶ。返り値は時計を止める関数 ---- */
  let pk = null;
  function pickClock(cb) {
    const me = (pk = { left: ON_TURN_MS, cb });
    return () => {
      if (pk === me) pk = null;
    };
  }
  /* 画面の時計（0.25秒ごとに、文字とバーだけ書きかえる） */
  function paint() {
    const el = document.getElementById('tclk'),
      pc = document.getElementById('pkclk'),
      stop = paused();
    const now = Date.now(),
      sec = ms => Math.min(30, Math.max(0, Math.ceil(ms / 1000))),
      bar = (n, ms) => n && (n.style.transform = `scaleX(${Math.min(1, Math.max(0, ms / ON_TURN_MS))})`);
    let big = '';
    if (el && G && G.online) {
      const gl = Math.max(0, gameEnd - now),
        busy = G.busy || G.picking || !G.wait,
        mine = !busy && G.wait.who === G.online.me,
        tl = sec(turnEnd - now);
      el.classList.toggle('mine', mine);
      el.classList.toggle('hurry', mine && !stop && tl <= 10);
      el.querySelector('.tl').textContent = stop ? '時計は止まっています' : busy ? '処理中' : mine ? 'あなたの番' : '相手の番';
      el.querySelector('.tn').textContent = busy ? '－' : tl;
      el.querySelector('.tg b').textContent = `${Math.floor(gl / 60000)}:${String(Math.floor(gl / 1000) % 60).padStart(2, '0')}`;
      bar(el.querySelector('.tbar i'), busy ? ON_TURN_MS : turnEnd - now);
      if (mine && !stop && tl <= 5) big = String(tl);
    }
    if (pc && pk) {
      const tl = sec(pk.left);
      pc.classList.toggle('hurry', !stop && tl <= 10);
      pc.querySelector('.tn').textContent = tl;
      bar(pc.querySelector('.tbar i'), pk.left);
    }
    /* 残り5秒からは、画面の真ん中にも大きく出す */
    let bg = document.getElementById('tbig');
    if (!big || view !== 'game' || dlg.open) return void (bg && bg.remove());
    if (!bg) {
      bg = document.createElement('div');
      bg.id = 'tbig';
      bg.setAttribute('aria-hidden', 'true');
      document.body.appendChild(bg);
    }
    if (bg.textContent !== big) {
      bg.textContent = big;
      bg.classList.remove('pop');
      void bg.offsetWidth;
      bg.classList.add('pop');
    }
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
          G.over = { winner: 0 };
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
      send({ t: 'state', n: ++seq, s: onEncode(), ck: { g: Math.max(0, gameEnd - now), t: Math.max(0, turnEnd - now) } });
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
      /* 相手が選ばないまま時間が過ぎたら、CPUと同じ考え方で選ぶ（相手の端末も30秒で自動で選ぶので、少し長めに待つ） */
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
    if (ix.length < w.min || ix.length > w.max || (m.r === 'back' && !w.back)) return w.res(null);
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
    g.online = { role: 'child', me: 1 };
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

/* ルームIDの入力をととのえる：全角→半角、小文字→大文字、空白や記号は取る（6文字まで） */
const onCodeNorm = v =>
  String(v || '')
    .normalize('NFKC')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);

/* ========== 対戦準備の画面（オンライン対戦を選んだ時） ========== */
function onlineSetup() {
  const box = $('#onl');
  if (!box) return;
  const on = document.querySelector('[name=mode]:checked')?.value === 'online';
  box.hidden = !on;
  $('#pside1').hidden = on;
  $('#sgo').hidden = on;
  if (!on) return void ($('#sd0').disabled = $('#sn0').disabled = false);
  $('#sd0l').textContent = 'あなたのデッキ';
  /* ルームを作った・参加したあとは、押した時のデッキと名前で決まり（選び直せないようにして、わかりやすくする） */
  const lock = Online.active();
  $('#sd0').disabled = $('#sn0').disabled = lock;
  if (typeof ME !== 'undefined' && ME) $('#sn0').placeholder = (ME.display_name || ME.login_id || 'あなた').slice(0, 12);
  const S = Online.state,
    err = Online.err ? `<p class="bad m0">${esc(Online.err)}</p>` : '';
  const use = S && S.deck ? `<p class="m0">使うデッキ：<b>${esc(S.deck.name)}</b></p>` : '';
  let h;
  if (!S || S.phase === 'end') {
    h = `<div class="onrow"><button type="button" class="hot" id="oncreate">ルームを作成</button><span class="mute fs13">ルームIDが出るので、相手に伝えてください</span></div>
<div class="onrow"><input id="oncode" type="text" maxlength="12" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="ルームID（6文字）" inputmode="text" /><button type="button" class="pri" id="onjoin">ルームに参加</button></div>`;
  } else if (S.phase === 'creating') {
    h = `<p class="m0">${S.role === 'host' ? 'ルームを作っています…' : 'ルームに参加しています…'}</p>${use}<div class="onrow"><button type="button" id="oncancel">やめる</button></div>`;
  } else if (S.phase === 'wait') {
    h = `<p class="m0">ルームID</p><p class="oncode" aria-label="ルームID">${esc(S.code)}</p><p class="mute m0">このIDを相手に伝えてください。相手が参加すると対戦が始まります。ほかのアプリに切りかえても、戻ればそのまま待てます。</p>${use}<div class="onrow"><button type="button" id="oncancel">ルームを閉じる</button></div>`;
  } else if (S.phase === 'join') {
    h = `<p class="m0">ルーム ${esc(S.code)} の親を待っています…</p>${use}<div class="onrow"><button type="button" id="oncancel">やめる</button></div>`;
  } else if (!G || !G.online) {
    h = `<p class="m0">とちゅうの対戦に戻っています…</p><div class="onrow"><button type="button" id="oncancel">退出する</button></div>`;
  } else {
    $('#resume').innerHTML = '';
    h = `<p class="m0">オンライン対戦中：${esc(S.peer || 'ルーム ' + (S.code || ''))}</p><div class="onrow"><button type="button" class="hot" data-view="game">対戦に戻る</button><button type="button" id="oncancel">退出する</button></div>`;
  }
  /* 中身が前と同じなら作り直さない（入力中のルームIDが消えたり、キーボードが閉じたりしないように）
     画面の再描画（画像の読み込み・アプリに戻った時など）のたびにここが呼ばれるため */
  if (box.dataset.h === h + err && box.firstChild) return;
  const keep = $('#oncode') ? $('#oncode').value : '';
  box.innerHTML = h + err;
  box.dataset.h = h + err;
  if ($('#oncode') && keep) $('#oncode').value = keep;
  const b = id => $('#' + id);
  if (b('oncreate')) b('oncreate').onclick = () => Online.create();
  if (b('onjoin')) b('onjoin').onclick = () => Online.join();
  if (b('oncode')) {
    /* 日本語キーボードで打っている途中（変換中）は書きかえない。全角の英数字は半角にする */
    const tidy = el => (el.value = onCodeNorm(el.value));
    b('oncode').oninput = e => {
      if (!e.isComposing) tidy(e.target);
    };
    b('oncode').addEventListener('compositionend', e => tidy(e.target));
    b('oncode').onkeydown = e => {
      if (e.key === 'Enter' && !e.isComposing) Online.join();
    };
  }
  if (b('oncancel'))
    b('oncancel').onclick = () => {
      Online.clearErr();
      const S = Online.state; /* 押した時点の状態で判断する（画面は作り直さないことがあるため） */
      if (S && S.phase === 'play' && G && G.online && !G.over && !G.online.ended)
        return confirmDlg('退出すると、この対戦は終わります。よろしいですか？', () => {
          Online.leave();
          G.online.ended = 'あなたが退出しました';
          renderSetup();
        });
      Online.leave();
    };
}
