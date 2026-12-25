/* カードゲームの共通部分 — c-online.js：オンライン対戦の本体（通信とルームの画面は shared/16h-room.js、残り時間は 16i-clock.js）
 *   ・親が「ルームを作成」してルームIDを伝え、子が「ルームに参加」でIDを入れてつながる
 *   ・ゲームを進めるのは親の端末だけ。子が選ぶ番は、選べるものを子に送って、答えを返してもらう
 *   ・1手の時間は ON_TURN_MS、試合全体は ONG.min 分。時間切れの手は、CPUと同じ考え方で自動で選ぶ。相手から25秒なにも届かなければ終わり
 *   ・「1手戻る」：どちらも、自分の最後の手の前まで戻せる（子は親にたのむ）。戻すと2人の画面に「〇〇が1手戻った」と出す（16i-clock.js の undoCut）
 *   ・やりとりは Supabase Realtime の非公開チャンネル（そのルームの2人だけ）で、サーバーには残さない
 * 相手から届いたものは「データ」：番号や数字の形を確かめ、文字は esc() を通す
 * ゲームごとの部分（各ゲームの online.js）：盤面を送る形 onEncode・onDecode、選ぶ場面を読む reqDec、固定する onLock、下の ONG
 *   min 試合の分数 / score(P) 時間切れの時の点 / why その理由 / mine(err) 押した時の選択 / hello(S) 親に送る選択 / accept(m, S) 断る理由の文か、始める関数
 *   auto(r) 時間切れの答え / pure(a) 送る答え / read(r, i) 届いた答え（だめなら null） / reqEnc(r) 選ぶ場面を送る形 / cutEnc・cutShow 大きな表示 / clear() 選びかけを消す / say(t) ログに書く */
const ON_VER = 6; /* 送る内容や時間を変えたら上げる（2人とも同じ版でないと始まらない） */
const DRAW = `${ONG.min}分たちました。引き分けです`;
const onStr = (s, n = 200) => String(s ?? '').replace(/[<>"`]/g, c => ({ '<': '＜', '>': '＞', '"': '＂', '`': '｀' })[c]).slice(0, n);
/* 盤面を送る・もどす時の共通部分（各ゲームの online.js の onEncode・onDecode が使う）。届いた数字と並びは、形を確かめてから使う（おかしければ throw → null） */
const onInt = (v, a, b) => { if (!Number.isInteger(v) || v < a || v > b) throw 0; return v; }, onArr = (a, n) => { if (!Array.isArray(a) || a.length > n) throw 0; return a; };
const onHead = X => ({ r: X.round, ph: X.phase, t: X.turn, f: X.first, fr: X.fresh, w: X.winner, rs: X.reason, n: X.names, lg: X.log.slice(-60).map(x => [x.p, x.t, x.c]) });
const onBack = s => ({ round: onInt(s.r, 0, 999), phase: onStr(s.ph, 20), turn: onInt(s.t, 0, 1), first: onInt(s.f, 0, 1), fresh: s.fr, winner: s.w === 0 || s.w === 1 ? s.w : null, reason: onStr(s.rs, 80), names: onArr(s.n, 2).map(x => onStr(x, 12)), log: onArr(s.lg, 60).map(a => ({ p: a[0] === 0 || a[0] === 1 ? a[0] : -1, t: onStr(a[1]), c: Array.isArray(a[2]) ? a[2].slice(0, 60) : null })) });
const Online = (() => {
  let S = null, timer = null, tick = 0, seq = 0, lastN = 0, sendT = null, errMsg = '', gameEnd = 0, turnEnd = 0, ask = null, undoN = 0; // undoN：最後に「1手戻る」をした時の番号（それより前の盤面を見て押したものは受けない）／ ask：子の返事を待っている選択 { id, r, res }
  const active = () => !!S && S.phase !== 'end', send = o => (S && S.rt ? S.rt.send(o) : false), okTopic = t => typeof t === 'string' && t.startsWith(CFG.game + '-room:') && /^[a-z]+-room:[0-9a-f-]{36}$/.test(t);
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
    if (now >= gameEnd) { // 時間切れ：点（ONG.score）が多いほうの勝ち
      const [a, b] = M.G.P.map(ONG.score); M.id++;
      if (a === b) { send({ t: 'draw' }); return end(DRAW); }
      Object.assign(M.G, { winner: a > b ? 0 : 1, reason: `${ONG.min}分たって、${ONG.why}`, phase: '決着' }); return finish();
    }
    if (now < turnEnd + (ask ? 1500 : 0)) return;
    if (ask) { const a = ask; ask = null; ONG.say(`時間切れ：${M.G.names[1]}の手を自動で選びました`); a.res(Cpu.pick(M.G, a.r, 1)); }
    else if (M.req) { ONG.say(`時間切れ：${M.G.names[0]}の手を自動で選びました`); if (dlg.open) dlg.close(); answer(ONG.auto(M.req.r)); }
  }
  setInterval(() => { // 画面の時計（描くのは 16i-clock.js）
    const on = S?.phase === 'play' && !!G?.online && !G.over, mine = on && !!M.req, now = Date.now();
    clockPaint({ stop: false, busy: !on || (S.role === 'host' && !mine && !ask), mine, turn: turnEnd - now, game: gameEnd - now });
  }, 250);
  function cleanup() { clearInterval(timer); clearTimeout(sendT); timer = sendT = null; ask = null; if (S?.rt) S.rt.close(); if (S?.topic) SB.rpc(CFG.game + '_close_room', { p_topic: S.topic }).catch(() => {}); }
  function end(why) {
    if (!S || S.phase === 'end') return; const was = S.phase; S.phase = 'end'; cleanup();
    if (was !== 'play') setErr(why);
    else if (G?.online && !G.over) { G.online.ended = why; M.req = null; M.hideWin = false; M.id++; playTick(); if (view === 'game') renderGame(); else toast(why); }
    onlineSetup();
  }
  function leave() { if (!S) return; if (S.phase !== 'end') { send({ t: 'bye' }); S.phase = 'end'; cleanup(); } S = null; onlineSetup(); }
  addEventListener('pagehide', () => { if (active()) send({ t: 'bye' }); });
  async function open(role, code, rpc) {
    if (active()) return; setErr(''); const d = ONG.mine(setErr); if (!d) return;
    const me = (S = { role, phase: 'creating', ...d, name: clean($('#sn0').value, myName0()), code, last: Date.now(), since: Date.now() }); onlineSetup();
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
  const create = () => open('host', '', async () => { const r = await SB.rpc(CFG.game + '_create_room', {}), x = Array.isArray(r) ? r[0] : r; if (!x || !okCode(x.code)) throw new Error('bad'); return x; });
  const join = () => { const code = onCodeNorm($('#oncode').value); if (!okCode(code)) return setErr('ルームIDは6文字です（英大文字と数字）'); return open('child', code, async () => ({ topic: await SB.rpc(CFG.game + '_join_room', { p_code: code }) })); };
  const hello = () => send({ t: 'hello', v: ON_VER, mv: MA.version, name: S.name, ...ONG.hello(S) });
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
      const go = ONG.accept(m, S); if (typeof go === 'string') return no(go);
      S.peer = clean(m.name, '相手'); S.phase = 'play'; undoLo = 0; gameEnd = Date.now() + ONG.min * 60000; turnEnd = Date.now() + ON_TURN_MS; toast(`${S.peer} さんが参加しました`);
      go([S.name, S.peer]); playStart('online'); show('game'); sendState(); return;
    }
    if (S.phase !== 'play' || !G?.online || G.over) return;
    if (m.t === 'ans' && ask && m.id === ask.id) { const v = ONG.read(ask.r, m.i); if (v === null) return; const a = ask; ask = null; a.res(v); }
    if (m.t === 'resign') resign(1);
    if (m.t === 'undo' && Number.isInteger(m.n) && m.n > undoN) undo(1);
  }
  const askRemote = r => new Promise(res => { ask = { id: ++seq, r, res }; turnEnd = Date.now() + ON_TURN_MS; M.req = null; renderGame(); sendState(); });
  const asked = () => { if (G?.online?.role === 'host') { turnEnd = Date.now() + ON_TURN_MS; queueState(); } };
  const queueState = () => { if (S?.role === 'host' && S.phase === 'play' && !sendT) sendT = setTimeout(sendState, 90); };
  function sendState() {
    clearTimeout(sendT); sendT = null; if (!S || S.role !== 'host' || S.phase !== 'play' || !M.G || !G?.online) return; const now = Date.now();
    send({ t: 'state', n: ++seq, s: onEncode(M.G), un: +(undoAt(1) >= 0), f0: M.first0, ck: [Math.max(0, gameEnd - now), Math.max(0, turnEnd - now)], ask: ask && { id: ask.id, r: ONG.reqEnc(ask.r) } });
  }
  /* ---- 1手戻る：p（0 親・1 子）が選んだばかりの1手の前まで、2人とも戻す ---- */
  /* 戻せるのは1手だけ：いまも自分の番で、同じターンの中で、あとに相手が何も選んでいない時。戻したら、次の手を選ぶまで戻せない（undoLo） */
  let undoLo = 0; // これより前の手には戻せない
  const askNow = () => (ask ? 1 : M.req ? 0 : -1); // いま選んでいる人
  const undoAt = p => {
    if (!G?.online || G.over || G.online.ended || M.G?.winner !== null || askNow() !== p) return -1;
    const i = M.log.findLastIndex(x => x[1] === 1), x = M.log[i];
    return i >= undoLo && x[3] === M.G.turn && M.log.slice(i).every(y => y[2] === p) ? i : -1;
  };
  const canUndo = () => !!S && S.phase === 'play' && !!G?.online && !G.over && !G.online.ended && (S.role === 'host' ? undoAt(0) >= 0 : !!G.online.un);
  function undo(p) {
    if (S?.role !== 'host' || S.phase !== 'play') return;
    const i = undoAt(p); if (i < 0) return;
    const nm = M.G.names[p]; ask = null; undoN = ++seq; undoLo = i; startGame(M.cfg, M.log.slice(0, i)); turnEnd = Date.now() + ON_TURN_MS;
    send({ t: 'undid', p }); undoCut(nm); queueState();
  }
  /* 押した時。子は、返事が来るまで続けて押せない */
  function askUndo() { if (!canUndo()) return; if (S.role === 'host') return undo(0); G.online.un = 0; send({ t: 'undo', n: lastN }); renderGame(); }
  /* 大きな表示（カットイン）を子にも出す */
  const sendCut = (k, d) => { const c = S?.role === 'host' && S.phase === 'play' && ONG.cutEnc(k, d); if (c) { sendState(); send({ t: 'cut', k, ...c }); } };
  /* 子 */
  function childMsg(m) {
    if (m.t === 'reject') { const w = onStr(m.why); leave(); return setErr(w); }
    if (m.t === 'draw') return end(DRAW);
    if (m.t === 'cut') { if (S.phase === 'play') ONG.cutShow(m); return; }
    if (m.t === 'undid') { if (S.phase === 'play' && M.G && (m.p === 0 || m.p === 1)) undoCut(M.G.names[m.p]); return; }
    if (m.t !== 'state' || !Number.isInteger(m.n) || m.n <= lastN) return;
    const X = onDecode(m.s); if (!X) return; lastN = m.n; const first = S.phase === 'join';
    if (first) { S.phase = 'play'; M.id++; Object.assign(M, { cfg: null, log: [], req: null, board: false, curtain: false, holder: null, hideWin: false, recd: false, peek: false, hide: false, aid: 0, done: 0 }); ONG.clear(); G = { mode: 'online', over: null, online: { role: 'child', me: 1, ended: '' } }; }
    if (!G?.online) return;
    M.G = X; G.online.un = m.un === 1; S.peer = X.names[0]; M.first0 = m.f0 === 0 || m.f0 === 1 ? m.f0 : null;
    if (Array.isArray(m.ck)) { gameEnd = Date.now() + Math.min(ONG.min * 60000, Math.max(0, +m.ck[0] || 0)); turnEnd = Date.now() + Math.min(ON_TURN_MS, Math.max(0, +m.ck[1] || 0)); }
    const id = m.ask && Number.isInteger(m.ask.id) ? m.ask.id : 0, r = id && id !== M.done ? reqDec(m.ask.r, X) : null;
    if (r) { if (M.aid !== id) { ONG.clear(); M.board = false; } M.aid = id; M.req = { r, res: a => { M.done = id; ONG.clear(); send({ t: 'ans', id, i: ONG.pure(a) }); renderGame(); } }; } else { M.req = null; ONG.clear(); }
    if (X.winner !== null && !G.over) { G.over = { winner: X.winner }; M.hideWin = false; }
    if (first) { toast('対戦を始めます'); playStart('online'); show('game'); } else renderGame();
  }
  return { active, send, create, join, leave, canUndo, undo: askUndo, askRemote, asked, queueState, sendState, sendCut, waitingPeer: () => (S?.role === 'host' ? !!ask : !M.req), deckId: () => S?.deck?.id || '', deckName: () => S?.deck?.name || '', get state() { return S; }, get err() { return errMsg; }, clearErr() { errMsg = ''; } };
})();

/* ---- ルームの画面（16h-room.js）に渡すもの ---- */
const ON_NOTE = '';
function onLeft() { M.id++; M.G = G = null; }
