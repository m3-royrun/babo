/* にじるーむ — online.js：オンライン対戦（しくみは、ばぼるーむの 16c-online.js と同じ）
 *   ・親が「ルームを作成」してルームIDを伝え、子が「ルームに参加」でIDを入れてつながる
 *   ・ゲームを進めるのは親の端末だけ。子が選ぶ番は、選べるものを子に送って、選んだ番号を返してもらう
 *   ・子に送る盤面では、親の手札・お互いの山札とハートの中身は送らない（枚数だけ）
 *   ・1手30秒・試合全体25分。時間切れの手は、CPUと同じ考え方で自動で選ぶ。相手から25秒なにも届かなければ終わり
 *   ・一手戻しはない。やりとりは Supabase Realtime の非公開チャンネル（そのルームの2人だけ）で、サーバーには残さない
 * 相手から届いたものは「データ」：番号や数字の形を確かめ、文字は esc() を通す */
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
      up = false,
      gone = false;
    const raw = o => {
      if (ws && ws.readyState === 1) ws.send(JSON.stringify(o));
    };
    const stop = () => {
      clearInterval(hb);
      clearInterval(tk);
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
    };
    return new Promise((res, rej) => {
      const fail = why => {
        if (gone) return;
        gone = true;
        const was = up;
        up = false;
        stop();
        if (was) on.down(why);
        else rej(new Error(why));
      };
      SB.token()
        .then(tok => {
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
            hb = setInterval(() => raw({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++ref) }), 25000);
            /* トークンの期限が切れる前に、新しいトークンを渡す */
            tk = setInterval(async () => {
              try {
                const t = await SB.token();
                if (t) raw({ topic: T, event: 'access_token', payload: { access_token: t }, ref: String(++ref), join_ref: joinRef });
              } catch (e) {}
            }, 4 * 60 * 1000);
          };
          ws.onmessage = e => {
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
              } else fail('ルームに入れませんでした');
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
const HID = { id: '?', n: '？', k: 'E', c: 'S', cost: 0, pow: 0, cl: '', tg: '', lim: '', io: 0, fx: '' };
function onEncode(X) { // 1（子）の手札とセットは送る。0（親）のものと、裏のカラーカードの色は送らない
  const c = x => [x.u, x.id], z = s => s && [c(s.c), s.un.map(c)], P = p => ({
    dk: X.P[p].deck.length, h: p === 1 ? X.P[p].hand.map(c) : X.P[p].hand.length, g: X.P[p].grave.map(c), nj: X.P[p].niji.join(''), co: X.P[p].col.map(v => (v ? (v.up ? v.c : '?') : '')),
    ch: z(X.P[p].ch), st: z(X.P[p].stage), se: X.P[p].set ? (p === 1 ? c(X.P[p].set) : 1) : 0, l: X.P[p].line.map(s => s && [c(s.c), +!!s.yoko, s.in, s.un.map(c), +!!s.hold, s.tmp.pow || 0, +!!s.tmp.allc, +!!s.tmp.nocall]),
  });
  return { r: X.round, ph: X.phase, t: X.turn, f: X.first, bt: X.bt && [X.bt.p, X.bt.l, X.bt.l2 ?? -1], fr: X.fresh, w: X.winner, rs: X.reason, n: X.names, lg: X.log.slice(-60).map(x => [x.p, x.t]), P: [P(0), P(1)] };
}
const onStr = (s, n = 200) => String(s ?? '').replace(/[<>"`]/g, c => ({ '<': '＜', '>': '＞', '"': '＂', '`': '｀' })[c]).slice(0, n);
function onDecode(s) { // 形がおかしければ null
  try {
    const int = (v, a, b) => { if (!Number.isInteger(v) || v < a || v > b) throw 0; return v; }, arr = (a, n) => { if (!Array.isArray(a) || a.length > n) throw 0; return a; };
    const c = a => { if (!Array.isArray(a) || !card(a[1])) throw 0; return { u: int(a[0], 1, 9999), id: a[1] }; }, cs = a => { const o = c(a); if (a[2]) o.sil = int(+a[2], 0, 999); return o; };
    let hu = -1; const hid = n => Array.from({ length: int(n, 0, 60) }, () => ({ u: hu--, id: '?' })), un = a => arr(a, 60).map(cs), zo = a => a && { c: cs(a[0]), un: un(a[1]) };
    const X = Object.create(Game.prototype);
    X.db = new Proxy({}, { get: (_, id) => (id === '?' ? HID : card(id) || HID) });
    X.P = arr(s.P, 2).map((p, k) => ({
      deck: hid(p.dk), hand: k === 1 ? arr(p.h, 60).map(cs) : hid(p.h), grave: arr(p.g, 60).map(cs), niji: [...onStr(p.nj, 7)].filter(c => COLS7.includes(c)), ch: zo(p.ch), stage: zo(p.st), set: p.se ? (k === 1 ? cs(p.se) : { u: hu--, id: '?' }) : null,
      col: arr(p.co, 7).map(v => (v === '' ? null : v === '?' ? { c: '?', up: false } : COLN[v] ? { c: v, up: true } : null)),
      line: arr(p.l, 5).map(a => a && { c: cs(a[0]), yoko: !!a[1], in: int(a[2], 0, 999), un: un(a[3]), hold: !!a[4], tmp: { pow: Number.isSafeInteger(a[5]) ? a[5] : 0, allc: +!!a[6], nocall: +!!a[7] } }),
    }));
    if (X.P.length !== 2 || X.P.some(p => p.line.length !== 5 || p.col.length !== 7)) return null;
    const bt = Array.isArray(s.bt) ? { p: int(s.bt[0], 0, 1), l: int(s.bt[1], 0, 4), l2: s.bt[2] === -1 ? null : int(s.bt[2], 0, 4) } : null;
    return Object.assign(X, { round: int(s.r, 0, 999), phase: onStr(s.ph, 20), turn: int(s.t, 0, 1), first: int(s.f, 0, 1), bt, once: new Set(), fresh: s.fr, winner: s.w === 0 || s.w === 1 ? s.w : null, reason: onStr(s.rs, 80), names: arr(s.n, 2).map(x => onStr(x, 12)), log: arr(s.lg, 60).map(a => ({ p: a[0] === 0 || a[0] === 1 ? a[0] : -1, t: onStr(a[1]) })) });
  } catch (e) { return null; }
}
/* 選ぶ場面を送る形に（カードは番号だけ） */
const reqEnc = r => ({ p: r.p, act: r.act, text: r.text, opts: r.opts.map(o => ({ ...o, c: o.c && [o.c.u, o.c.id] })), show: (r.show || []).map(c => [c.u, c.id]), sel: r.sel || [] });
function reqDec(r, X) {
  if (!r || r.p !== 1 || !Array.isArray(r.opts) || !r.opts.length || r.opts.length > 400) return null;
  const all = new Map(X.P.flatMap(P => [...P.hand, ...P.grave, ...(P.set ? [P.set] : []), ...(P.ch ? [P.ch.c] : []), ...(P.stage ? [P.stage.c] : []), ...P.line.flatMap(s => (s ? [s.c] : []))]).map(c => [c.u, c])), n = v => (Number.isInteger(v) ? v : undefined);
  const c = a => { if (!Array.isArray(a) || !card(a[1]) || !Number.isInteger(a[0])) return undefined; if (!all.has(a[0])) all.set(a[0], { u: a[0], id: a[1] }); return all.get(a[0]); };
  return { p: 1, act: onStr(r.act, 20), text: onStr(r.text), show: (Array.isArray(r.show) ? r.show : []).slice(0, 20).map(c).filter(Boolean), sel: (Array.isArray(r.sel) ? r.sel : []).slice(0, 20).map(n), opts: r.opts.map(o => ({ k: onStr(o?.k, 8), u: n(o?.u), l: n(o?.l), l2: n(o?.l2), p: n(o?.p), i: n(o?.i), v: COLN[o?.v] ? o.v : '', up: o?.up === 1 ? 1 : 0, pay: n(o?.pay), label: onStr(o?.label, 80), c: c(o?.c) })) };
}

/* ========== オンライン対戦 ========== */
const ON_VER = 1, ON_GAME_MS = 25 * 60 * 1000, ON_TURN_MS = 30 * 1000;
const Online = (() => {
  let S = null, timer = null, tick = 0, seq = 0, lastN = 0, sendT = null, errMsg = '', gameEnd = 0, turnEnd = 0, ask = null; // ask：子の返事を待っている選択 { id, r, res }
  const active = () => !!S && S.phase !== 'end', send = o => (S && S.rt ? S.rt.send(o) : false), okTopic = t => typeof t === 'string' && /^niji-room:[0-9a-f-]{36}$/.test(t);
  const clean = (v, d) => String(v || '').replace(/[\u0000-\u001f\u007f<>"`]/g, '').trim().slice(0, 12) || d, setErr = m => { errMsg = m || ''; onlineSetup(); };
  const connect = topic => RT.open(topic, { msg: onMsg, down: end });
  function startTimer() {
    clearInterval(timer); tick = 0;
    timer = setInterval(() => {
      if (!active()) return; const now = Date.now(); tick++;
      if (S.phase === 'play') { if (tick % 2 === 0) send({ t: 'ping' }); if (now - S.last > 25000) return end('相手との接続が切れました'); if (S.role === 'host') hostClock(now); }
      if (S.phase === 'join') { if (now - S.since > 20000) { leave(); return setErr('ルームの相手が見つかりませんでした。ルームIDを確かめてください'); } if (tick % 2 === 0) hello(); }
    }, 1000);
  }
  function hostClock(now) {
    if (!M.G || !G?.online || G.over) return;
    if (now >= gameEnd) { // 25分：にじエリアのカラーカードが少ないほうの勝ち
      const [a, b] = M.G.P.map(P => 7 - P.niji.length); M.id++;
      if (a === b) { send({ t: 'draw' }); return end('25分たちました。引き分けです'); }
      Object.assign(M.G, { winner: a > b ? 0 : 1, reason: '25分たって、にじエリアのカラーカードが少ない', phase: '決着' }); return finish();
    }
    if (now < turnEnd + (ask ? 1500 : 0)) return;
    if (ask) { const a = ask; ask = null; M.G.say(`時間切れ：${M.G.names[1]}の手を自動で選びました`); a.res(Cpu.pick(M.G, a.r, 1)); }
    else if (M.req) { M.G.say(`時間切れ：${M.G.names[0]}の手を自動で選びました`); if (dlg.open) dlg.close(); answer(M.req.r.opts[Cpu.pick(M.G, M.req.r, 1)]); }
  }
  setInterval(() => { // 画面の時計
    const g = $('#gclk'), t = $('#tclk'); if (!g || !G?.online || G.over) return;
    const now = Date.now(), gl = Math.max(0, gameEnd - now), tl = Math.min(30, Math.max(0, Math.ceil((turnEnd - now) / 1000)));
    g.textContent = `${Math.floor(gl / 60000)}:${String(Math.floor(gl / 1000) % 60).padStart(2, '0')}`; t.textContent = tl; t.parentElement.classList.toggle('hurry', tl <= 10);
  }, 500);
  function cleanup() { clearInterval(timer); clearTimeout(sendT); timer = sendT = null; ask = null; if (S?.rt) S.rt.close(); if (S?.topic) SB.rpc('niji_close_room', { p_topic: S.topic }).catch(() => {}); }
  function end(why) {
    if (!S || S.phase === 'end') return; const was = S.phase; S.phase = 'end'; cleanup();
    if (was !== 'play') setErr(why);
    else if (G?.online && !G.over) { G.online.ended = why; M.req = null; M.hideWin = false; M.id++; playTick(); if (view === 'game') renderGame(); else toast(why); }
    onlineSetup();
  }
  function leave() { if (!S) return; if (S.phase !== 'end') { send({ t: 'bye' }); S.phase = 'end'; cleanup(); } S = null; onlineSetup(); }
  addEventListener('pagehide', () => { if (active()) send({ t: 'bye' }); });
  function myDeck() {
    const d = pickDeck($('#sd0').value); if (!d) return void setErr('50枚そろったデッキを選んでください');
    const k = deckCheck(d); if (k.errs.length) return void setErr('構築条件を満たしていません：' + k.errs.join('、')); setErr(''); return structuredClone(d); // 押した時のデッキの写し（待っている間に編集・同期されても変わらない）
  }
  async function open(role, code, rpc) {
    if (active()) return; const d = myDeck(); if (!d) return;
    const me = (S = { role, phase: 'creating', deck: d, name: clean($('#sn0').value, myName0()), code, last: Date.now(), since: Date.now() }); onlineSetup();
    try {
      const r = await rpc(); me.code = r.code || code; if (!okTopic(r.topic)) throw new Error('bad'); me.topic = r.topic; if (S !== me) return;
      me.rt = await connect(me.topic); if (S !== me) return void me.rt.close();
      me.phase = role === 'host' ? 'wait' : 'join'; me.since = me.last = Date.now(); lastN = 0; startTimer(); if (role === 'child') hello(); onlineSetup();
    } catch (e) {
      if (S === me) { me.rt?.close(); S = null; } const m = String(e?.message || '');
      setErr(e?.code === 'offline' ? '通信できません。電波のよいところでもう一度試してください' : /could not find/i.test(m) ? 'オンライン対戦はまだ準備中です' : /own room/.test(m) ? '自分で作ったルームには参加できません' : /full/.test(m) ? 'このルームはもう対戦相手が決まっています' : /not found/.test(m) ? 'ルームが見つかりません（IDがちがうか、作ってから30分たっています）' : role === 'host' ? 'ルームを作れませんでした' : 'ルームに参加できませんでした');
    }
  }
  const okCode = c => /^[A-HJ-NP-Z2-9]{6}$/.test(c);
  const create = () => open('host', '', async () => { const r = await SB.rpc('niji_create_room', {}), x = Array.isArray(r) ? r[0] : r; if (!x || !okCode(x.code)) throw new Error('bad'); return x; });
  const join = () => { const code = onCodeNorm($('#oncode').value); if (!okCode(code)) return setErr('ルームIDは6文字です（英大文字と数字）'); return open('child', code, async () => ({ topic: await SB.rpc('niji_join_room', { p_code: code }) })); };
  const hello = () => send({ t: 'hello', v: ON_VER, mv: MA.version, name: S.name, dn: S.deck.name.slice(0, 40), cards: S.deck.cards });
  function onMsg(m) {
    if (!active() || !m || typeof m.t !== 'string') return; S.last = Date.now(); if (m.t === 'ping') return;
    if (m.t === 'bye') return S.role === 'host' && S.phase === 'wait' ? undefined : end(S.phase === 'play' ? '相手が退出しました' : '相手がルームを閉じました');
    return S.role === 'host' ? hostMsg(m) : childMsg(m);
  }
  /* 親 */
  function hostMsg(m) {
    if (m.t === 'hello') {
      if (S.phase !== 'wait') return; const no = why => send({ t: 'reject', why });
      if (m.v !== ON_VER) return no('アプリの版がちがいます。2人ともアプリを開き直してください');
      if (m.mv !== MA.version) return no('カード情報の版がちがいます。2人ともアプリを開き直してください');
      const cs = {}; let ok = !!m.cards && typeof m.cards === 'object'; for (const [id, k] of Object.entries(ok ? m.cards : {}).slice(0, 60)) if (card(id) && Number.isInteger(k) && k > 0 && k <= 4) cs[id] = k; else ok = false;
      const d = { id: '', name: onStr(m.dn, 40), cards: cs }; if (!ok || deckCheck(d).errs.length) return no('構築条件を満たしていないデッキです');
      S.peer = clean(m.name, '相手'); S.phase = 'play'; gameEnd = Date.now() + ON_GAME_MS; turnEnd = Date.now() + ON_TURN_MS; toast(`${S.peer} さんが参加しました`);
      startGame(makeCfg('online', S.deck, d, [S.name, S.peer], '')); playStart('online'); show('game'); sendState(); return;
    }
    if (S.phase !== 'play' || !G?.online || G.over) return;
    if (m.t === 'ans' && ask && m.id === ask.id && Number.isInteger(m.i) && ask.r.opts[m.i]) { const a = ask; ask = null; a.res(m.i); }
    if (m.t === 'resign') resign(1);
  }
  const askRemote = r => new Promise(res => { ask = { id: ++seq, r, res }; turnEnd = Date.now() + ON_TURN_MS; M.req = null; renderGame(); sendState(); });
  const asked = () => { if (G?.online?.role === 'host') { turnEnd = Date.now() + ON_TURN_MS; queueState(); } };
  const queueState = () => { if (S?.role === 'host' && S.phase === 'play' && !sendT) sendT = setTimeout(sendState, 90); };
  function sendState() {
    clearTimeout(sendT); sendT = null; if (!S || S.role !== 'host' || S.phase !== 'play' || !M.G || !G?.online) return; const now = Date.now();
    send({ t: 'state', n: ++seq, s: onEncode(M.G), f0: M.first0, ck: [Math.max(0, gameEnd - now), Math.max(0, turnEnd - now)], ask: ask && { id: ask.id, r: reqEnc(ask.r) } });
  }
  /* カットイン（ターン・バトル・カラーコール）を子にも出す */
  const sendCut = (k, d) => { if (S?.role === 'host' && S.phase === 'play') { sendState(); send({ t: 'cut', k, p: d.p, a: d.a, b: d.b, c: d.c, ok: d.ok, n: d.n, m: d.m }); } };
  /* 子 */
  function childMsg(m) {
    if (m.t === 'reject') { const w = onStr(m.why); leave(); return setErr(w); }
    if (m.t === 'draw') return end('25分たちました。引き分けです');
    if (m.t === 'cut') {
      const n = v => Number.isSafeInteger(v) && v >= 0, p = m.p === 0 || m.p === 1; if (S.phase !== 'play') return;
      if (m.k === 'note') return toast(onStr(m.m, 120));
      if ((m.k === 'turn' && p) || (m.k === 'battle' && n(m.a) && n(m.b)) || (m.k === 'color' && COLN[m.c] && n(m.n) && m.n <= 7)) cutin(m.k, { p: m.p, a: m.a, b: m.b, c: m.c, ok: m.ok === true, n: m.n });
      return;
    }
    if (m.t !== 'state' || !Number.isInteger(m.n) || m.n <= lastN) return;
    const X = onDecode(m.s); if (!X) return; lastN = m.n; const first = S.phase === 'join';
    if (first) { S.phase = 'play'; M.id++; Object.assign(M, { cfg: null, log: [], req: null, sel: null, curtain: false, holder: null, hideWin: false, recd: false, peek: false, hide: false, aid: 0, done: 0 }); G = { mode: 'online', over: null, online: { role: 'child', me: 1, ended: '' } }; }
    if (!G?.online) return;
    M.G = X; S.peer = X.names[0]; M.first0 = m.f0;
    if (Array.isArray(m.ck)) { gameEnd = Date.now() + Math.min(ON_GAME_MS, Math.max(0, +m.ck[0] || 0)); turnEnd = Date.now() + Math.min(ON_TURN_MS, Math.max(0, +m.ck[1] || 0)); }
    const id = m.ask && Number.isInteger(m.ask.id) ? m.ask.id : 0, r = id && id !== M.done ? reqDec(m.ask.r, X) : null;
    if (r) { if (M.aid !== id) M.sel = null; M.aid = id; M.req = { r, res: i => { M.done = id; M.sel = null; send({ t: 'ans', id, i }); renderGame(); } }; } else { M.req = null; M.sel = null; }
    if (X.winner !== null && !G.over) { G.over = { winner: X.winner }; M.hideWin = false; }
    if (first) { toast('対戦を始めます'); playStart('online'); show('game'); } else renderGame();
  }
  return { active, send, create, join, leave, askRemote, asked, queueState, sendState, sendCut, waitingPeer: () => (S?.role === 'host' ? !!ask : !M.req), deckId: () => S?.deck?.id || '', deckName: () => S?.deck?.name || '', get state() { return S; }, get err() { return errMsg; }, clearErr() { errMsg = ''; } };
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
  /* ルームを作った・参加したあとは、押した時のデッキと名前で決まり（shared/16b-deck-lock.js） */
  deckLock(on && Online.active() ? Online.state : null);
  if (!on) return;
  $('#sd0l').textContent = 'あなたのデッキ';
  if (typeof ME !== 'undefined' && ME) $('#sn0').placeholder = myName0();
  const S = Online.state,
    err = Online.err ? `<p class="bad m0">${esc(Online.err)}</p>` : '';
  let h;
  if (!S || S.phase === 'end') {
    h = `<div class="onrow"><button type="button" class="hot" id="oncreate">ルームを作成</button><span class="mute fs13">ルームIDが出るので、相手に伝えてください</span></div>
<div class="onrow"><input id="oncode" type="text" maxlength="12" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="ルームID（6文字）" inputmode="text" /><button type="button" class="pri" id="onjoin">ルームに参加</button></div>`;
  } else if (S.phase === 'creating') {
    h = `<p class="m0">${S.role === 'host' ? 'ルームを作っています…' : 'ルームに参加しています…'}</p><div class="onrow"><button type="button" id="oncancel">やめる</button></div>`;
  } else if (S.phase === 'wait') {
    h = `<p class="m0">ルームID</p><p class="oncode" aria-label="ルームID">${esc(S.code)}</p><p class="mute m0">このIDを相手に伝えてください。相手が参加すると対戦が始まります。</p><div class="onrow"><button type="button" id="oncancel">ルームを閉じる</button></div>`;
  } else if (S.phase === 'join') {
    h = `<p class="m0">ルーム ${esc(S.code)} の親を待っています…</p><div class="onrow"><button type="button" id="oncancel">やめる</button></div>`;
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
          M.id++;
          M.G = G = null;
          renderSetup();
        });
      Online.leave();
    };
}
