/* カードゲームの共通部分 — c-online.js：オンライン対戦の本体（通信とルームの画面は shared/16h-room.js、「あなたの番」の帯は 16i-clock.js）
 *   ・親が「ルームを作成」してルームIDを伝え、子が「ルームに参加」でIDを入れてつながる
 *   ・ゲームを進めるのは親の端末だけ。子が選ぶ番は、選べるものを子に送って、答えを返してもらう
 *   ・時間制限はない（1手も、試合全体も）
 *   ・通信が切れたら自動でつなぎ直し、つながったら親がいまの盤面を送り直す。3分たっても戻らない時・相手が退出した時は、その対戦は終わり
 *   ・途中で消えた通信は送り直す：盤面には番号を付け、子は抜けに気づいたら親にたのむ（need）。子の答えは、親が受け取るまで送り直す
 *   ・アプリを開き直した時も同じ対戦に戻る：どちらの端末もルームの情報を、親の端末は試合の設定と手の記録も、その端末の中にだけ控えておく（盤面は記録から作り直す）
 *   ・「1手戻る」：どちらも、自分の番の間だけ、自分の手を続けて6回まで戻せる（UNDO_MAX。子は親にたのむ）。戻すと2人の画面に「〇〇が1手戻った」と出す（16i-clock.js の undoCut）
 *   ・決着のあと、同じルームのまま「もう一度対戦」できる（2人とも押したら、親が次の試合を始める。S.no … 何試合目か。画面は 16h-room.js の onAgainH）
 *   ・やりとりは Supabase Realtime の非公開チャンネル（そのルームの2人だけ）で、サーバーには残さない
 * 相手から届いたものは「データ」：番号や数字の形を確かめ、文字は esc() を通す
 * ゲームごとの部分（各ゲームの online.js）：盤面を送る形 onEncode・onDecode、選ぶ場面を読む reqDec、固定する onLock、下の ONG
 *   mine(err) 押した時の選択 / hello(S) 親に送る選択 / accept(m, S) 断る理由の文か、始める関数
 *   pure(a) 送る答え / read(r, i) 届いた答え（だめなら null） / reqEnc(r) 選ぶ場面を送る形 / cutEnc・cutShow 大きな表示 / clear() 選びかけを消す / say(t) ログに書く */
const ON_VER = 14; /* 送る内容を変えたら上げる（2人とも同じ版でないと始まらない） */
const ON_QUIET_MS = 12 * 1000, ON_BACK_MS = 3 * 60 * 1000; // なにも届かなければ「相手の通信が切れた」とみなす時間・戻るのを待つ時間（バボカと同じ）
const onStr = (s, n = 200) => String(s ?? '').replace(/[<>"`]/g, c => ({ '<': '＜', '>': '＞', '"': '＂', '`': '｀' })[c]).slice(0, n);
/* 盤面を送る・もどす時の共通部分（各ゲームの online.js の onEncode・onDecode が使う）。届いた数字と並びは、形を確かめてから使う（おかしければ throw → null） */
const onInt = (v, a, b) => { if (!Number.isInteger(v) || v < a || v > b) throw 0; return v; }, onArr = (a, n) => { if (!Array.isArray(a) || a.length > n) throw 0; return a; };
const onHead = X => ({ r: X.round, ph: X.phase, t: X.turn, f: X.first ?? 0, fr: X.fresh, w: X.winner, rs: X.reason, n: X.names, lg: X.log.slice(-60).map(x => [x.p, x.t, x.c]) });
const onBack = s => ({ round: onInt(s.r, 0, 999), phase: onStr(s.ph, 20), turn: onInt(s.t, 0, 1), first: onInt(s.f, 0, 1), fresh: s.fr, winner: s.w === 0 || s.w === 1 ? s.w : null, reason: onStr(s.rs, 80), names: onArr(s.n, 2).map(x => onStr(x, 12)), log: onArr(s.lg, 60).map(a => ({ p: a[0] === 0 || a[0] === 1 ? a[0] : -1, t: onStr(a[1]), c: Array.isArray(a[2]) ? a[2].slice(0, 60) : null })) });
const onNo = v => (Number.isInteger(v) && v > 0 && v < 1000 ? v : 1); // 何試合目か
const Online = (() => {
  let S = null, timer = null, tick = 0, seq = Date.now() /* 親が開き直しても、前より大きい番号から始まるように */, lastN = 0, sendT = null, errMsg = '', ask = null, undoN = 0; // undoN：最後に「1手戻る」をした時の番号（それより前の盤面を見て押したものは受けない）／ ask：子の返事を待っている選択 { id, r, res }
  const active = () => !!S && S.phase !== 'end', send = o => (S && S.rt ? S.rt.send(o) : false), okTopic = t => typeof t === 'string' && t.startsWith(CFG.game + '-room:') && /^[a-z]+-room:[0-9a-f-]{36}$/.test(t);
  const clean = (v, d) => String(v || '').replace(/[\u0000-\u001f\u007f<>"`]/g, '').trim().slice(0, 12) || d, setErr = m => { errMsg = m || ''; onlineSetup(); };
  const connect = topic => { const s = S; return RT.open(topic, { msg: m => S === s && onMsg(m), down: () => S === s && relink() }); };
  const played = () => !!G?.online && !G.over && !G.online.ended;
  /* 対戦中にどちらかの通信が切れているか */
  const paused = () => !!S && S.phase === 'play' && (S.net === 're' || !!S.away) && (!G?.online || played());
  /* 自分の通信が切れた：つながるまで繰り返す */
  let wake = null; // つなぎ直しの待ち時間を切り上げる
  async function relink() {
    const s = S; if (!s || s.phase === 'end' || s.net === 're') return;
    s.rt?.close(); s.rt = null; s.net = 're'; bar();
    for (let n = 0, denied = 0; S === s && s.phase !== 'end'; n++) {
      try {
        const rt = await connect(s.topic); if (S !== s || s.phase === 'end') return rt.close();
        s.rt = rt; s.net = 'ok'; s.quiet = 0; if (!s.away) s.out = 0;
        if (s.phase === 'join') hello(); else if (s.phase === 'play') { send({ t: 'back' }); if (s.role === 'host') sendState(); else if (s.pend) send(s.pend); }
        bar(); return onlineSetup();
      } catch (e) {
        if (S !== s || s.phase === 'end') return;
        if (e?.denied && ++denied >= 4) return end(s.phase === 'play' ? 'ルームがなくなったため、対戦は終わりました' : 'ルームがなくなりました'); // 何度も断られる時は、ルームがもうない
      }
      await new Promise(r => { const t = setTimeout(r, Math.min(5000, 700 * 2 ** n)); wake = () => { clearTimeout(t); r(); }; }); wake = null;
    }
  }
  /* アプリに戻ってきた時・電波が戻った時は、すぐに確かめる */
  function recheck() { if (!active()) return; if (S.net === 're') wake?.(); else S.rt?.check(); }
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && recheck());
  addEventListener('online', recheck); addEventListener('pageshow', e => e.persisted && recheck());
  const bar = () => netBarPaint(paused() && { re: S.net === 're', peer: S.peer, left: ON_BACK_MS - (S.out || 0), leave() { leave(); if (played()) G.online.ended = 'あなたが退出しました'; view === 'game' ? renderGame() : view === 'play' && renderSetup(); } });

  /* ---- 開き直した時に戻れるように、この端末に控えておく ---- */
  const SK = 'online', forget = () => { savedL = ''; for (const k of [SK, SK + 'g']) if (store.get(k, null)) store.set(k, null); }; let savedL = ''; // online：ルーム／ onlineg：親の試合の設定と手の記録（手が進んだ時だけ書く）
  function save(closed) {
    if (S?.phase === 'play' && G?.online && !played()) return forget();
    if (!S || !(S.phase === 'wait' && S.role === 'host') && !(S.phase === 'play' && (!G?.online || played()))) return;
    const { rt, pend, ...keep } = S, now = Date.now(), o = { uid: SB.session?.uid || '', at: now, closed: !!closed, mv: MA.version, S: keep, play: typeof PLAY !== 'undefined' && PLAY?.mode === 'online' && !PLAY.done ? PLAY.id : null };
    if (S.phase === 'play' && S.role === 'host') { if (!M.cfg || !G?.online) return; const k = S.topic + M.id + ':' + M.log.length; if (k !== savedL) { store.set(SK + 'g', { t: S.topic, cfg: M.cfg, log: M.log }); savedL = k; } Object.assign(o, { lo: back.at, ln: back.cfg === M.cfg ? back.n : 0 }); }
    store.set(SK, o);
  }
  /* アプリを開いた時：とちゅうの対戦（待っているルーム）があれば戻る */
  async function resume() {
    const m = store.get(SK, null); if (!m || ADMIN || S) return;
    const g = store.get(SK + 'g', null), k = m.S || {}, okm = m.uid === (SB.session?.uid || '') && okTopic(k.topic) && ((k.phase === 'play' && (k.role === 'child' || (k.role === 'host' && g?.t === k.topic && g.cfg && Array.isArray(g.log) && m.mv === MA.version))) || (k.phase === 'wait' && k.role === 'host')) && Date.now() - m.at < (k.phase === 'play' ? 10 : 30) * 60000;
    if (!okm) return forget();
    /* ほかのタブで対戦中かもしれない時は、少し待って確かめる（動いていれば2秒ごとに at が新しくなる） */
    if (!m.closed && Date.now() - m.at < 6000) { await new Promise(r => setTimeout(r, 5000)); const n = store.get(SK, null); if (!n || n.at !== m.at || active() || view === 'game') return; }
    if (active()) return;
    S = { ...k, net: 'ok', quiet: 0, out: 0, away: k.phase === 'play' }; lastN = 0; // 相手の様子がわかるまでは、待っている扱い
    const md = document.querySelector('[name=mode][value=online]'); if (md) md.checked = true;
    if (k.phase === 'play' && typeof m.play === 'string') PLAY = { id: m.play, mode: 'online', done: false };
    if (k.phase === 'play' && k.role === 'host') { back = { cfg: g.cfg, at: onInt(m.lo, 0, 1e6), n: onInt(m.ln ?? 0, 0, UNDO_MAX) }; startGame(g.cfg, g.log); show('game'); toast('とちゅうの対戦に戻りました'); }
    startTimer(); relink(); if (view !== 'game') renderSetup();
  }
  function startTimer() {
    clearInterval(timer); tick = 0;
    timer = setInterval(() => {
      if (!active()) return; tick++;
      if (tick % 2) return; save();
      if (S.phase === 'play') { if (tick % 4 === 0) send(S.role === 'host' ? { t: 'ping', n: sentN } : { t: 'ping' }); if (S.pend) send(S.pend); agTell(); } // 合図は4秒ごと（Realtime の通信の回数をへらす）
      if (S.phase === 'join') { if (Date.now() - S.since > ON_BACK_MS) { leave(); return setErr('ルームの相手が見つかりませんでした。ルームIDを確かめてください'); } hello(); }
    }, 1000);
  }
  let lastTick = Date.now();
  setInterval(() => { // 切れているかの見はりと、「あなたの番」の帯（描くのは 16i-clock.js）
    { const t = Date.now(), dt = t - lastTick, slept = dt > 5000; lastTick = t; // slept：アプリが裏にいて止まっていた
      if (S?.phase === 'play') {
        if (slept) recheck();
        if (!slept && (!G?.online || played())) {
          S.quiet = (S.quiet || 0) + dt; if (!S.away && S.quiet > ON_QUIET_MS) S.away = true;
          if (S.away) S.rt?.check(); // 相手が静かな時は、自分の通信が切れていないかも確かめる
          S.out = S.net === 're' || S.away ? (S.out || 0) + dt : 0;
          if (S.out >= ON_BACK_MS) { send({ t: 'bye', lost: 1 }); end(S.net === 're' ? '通信が戻らなかったため、対戦は終わりました' : '相手の通信が戻らなかったため、対戦は終わりました'); }
        }
      }
      bar(); }
    const on = S?.phase === 'play' && !!G?.online && !G.over, mine = on && !!M.req;
    clockPaint({ stop: paused(), busy: !on || (S.role === 'host' && !mine && !ask), mine });
  }, 250);
  function cleanup() { clearInterval(timer); clearTimeout(sendT); timer = sendT = null; ask = null; forget(); wake?.(); if (S?.rt) S.rt.close(); if (S?.topic) SB.rpc(CFG.game + '_close_room', { p_topic: S.topic }).catch(() => {}); }
  function end(why) {
    if (!S || S.phase === 'end') return; const was = S.phase; S.phase = 'end'; cleanup();
    if (was !== 'play') setErr(why);
    else if (G?.online && !G.over) { G.online.ended = why; M.req = null; M.hideWin = false; M.id++; playTick(); if (view === 'game') renderGame(); else toast(why); }
    else if (G?.online && view === 'game') renderGame(); // 決着のあとに相手が退出した：「もう一度」を消す
    bar(); onlineSetup();
  }
  function leave(fin) { if (!S) return; if (S.phase !== 'end') { send({ t: 'bye', ...(fin ? { fin: 1 } : {}) }); /* fin …「対戦終了」 */ S.phase = 'end'; cleanup(); } S = null; bar(); onlineSetup(); }
  /* アプリを閉じた・読み込み直した：対戦の途中なら、開き直して戻れるようにしておく */
  addEventListener('pagehide', () => { if (!active()) return; if ((S.phase === 'wait' && S.role === 'host') || (S.phase === 'play' && (!G?.online || played()))) { save(true); send({ t: 'away' }); } else send({ t: 'bye' }); });
  async function open(role, code, rpc) {
    if (active()) return; setErr(''); const d = ONG.mine(setErr); if (!d) return;
    const me = (S = { role, phase: 'creating', ...d, name: clean($('#sn0').value, myName0()), code, net: 'ok', quiet: 0, out: 0, since: Date.now() }); onlineSetup();
    try {
      const r = await rpc(); me.code = r.code || code; if (!okTopic(r.topic)) throw new Error('bad'); me.topic = r.topic; if (S !== me) return;
      me.rt = await connect(me.topic); if (S !== me) return void me.rt.close();
      me.phase = role === 'host' ? 'wait' : 'join'; me.since = Date.now(); lastN = 0; startTimer(); save(); if (role === 'child') hello(); onlineSetup();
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
    if (!active() || !m || typeof m.t !== 'string') return;
    if (m.t === 'away') { if (S.phase === 'play') S.away = true; return bar(); } // 相手がアプリを閉じた（開き直すかもしれないので待つ）
    S.quiet = 0;
    if (S.away) { S.away = false; S.out = 0; bar(); if (m.t !== 'bye') { if (S.role === 'host') sendState(); if (played()) toast('通信が戻りました'); } }
    if (m.t === 'ping') { if (S.role === 'child' && S.phase === 'play' && Number.isInteger(m.n) && m.n > lastN) send({ t: 'need' }); return; } // 届いていない盤面がある
    if (m.t === 'back' || m.t === 'need') return S.role === 'host' ? sendState() : undefined;
    if (m.t === 'bye') return S.role === 'host' && S.phase === 'wait' ? undefined : end(S.phase !== 'play' ? '相手がルームを閉じました' : m.lost ? '通信が戻らなかったため、対戦は終わりました' : m.fin ? '相手が対戦を終了しました' : '相手が退出しました');
    if (m.t === 'again' || m.t === 'againNo') return gotAgain(m);
    return S.role === 'host' ? hostMsg(m) : childMsg(m);
  }
  /* ---- もう一度対戦：押したことを、始まるまで送り続ける（子は、使うデッキ・機士もいっしょに） ---- */
  let agm = null; // 親：子から届いた「もう一度」
  const agTell = () => { if (S?.phase === 'play' && S.ag && G?.over) send({ t: 'again', no: S.no, ...(S.role === 'child' ? ONG.hello(S) : {}) }); };
  function again(d) { if (S?.phase !== 'play' || !G?.online || !G.over || S.ag) return; if (d) Object.assign(S, d); S.ag = 1; agTell(); agGo(); if (view === 'game') renderGame(); }
  function gotAgain(m) {
    if (S.phase !== 'play' || !G?.online || !G.over || m.no !== S.no) return;
    if (m.t === 'againNo') { if (S.role !== 'child') return; S.ag = 0; toast(onStr(m.why)); return view === 'game' ? renderGame() : undefined; }
    const first = !S.agp; S.agp = 1; if (S.role === 'host') agm = m; if (first && !S.ag) toast(`${S.peer} さんが、もう一度対戦したいそうです`); agGo(); if (first && view === 'game') renderGame();
  }
  /* 親：2人ともそろったら、次の試合を始める */
  function agGo() {
    if (S.role !== 'host' || !S.ag || !agm) return; const go = ONG.accept(agm, S);
    if (typeof go === 'string') { agm = null; S.agp = 0; return void send({ t: 'againNo', no: S.no, why: go }); }
    agm = null; ask = null; S.no++; S.ag = S.agp = 0; begin(go);
  }
  function begin(go) { go([S.name, S.peer]); playStart('online'); show('game'); sendState(); save(); }
  /* 親 */
  function hostMsg(m) {
    if (m.t === 'hello') {
      if (S.phase === 'play' && m.v === ON_VER) return sendState(); // はじめの盤面が届いていなかった
      if (S.phase !== 'wait') return; const no = why => send({ t: 'reject', why });
      if (m.v !== ON_VER) return no('アプリの版がちがいます。2人ともアプリを開き直してください');
      if (m.mv !== MA.version) return no('カード情報の版がちがいます。2人ともアプリを開き直してください');
      const go = ONG.accept(m, S); if (typeof go === 'string') return no(go);
      S.peer = clean(m.name, '相手'); S.phase = 'play'; S.no = 1; S.ag = S.agp = 0; toast(`${S.peer} さんが参加しました`); return begin(go);
    }
    if (S.phase !== 'play' || !G?.online || G.over) return;
    if (m.t === 'ans' && ask && m.id === ask.id) { const v = ONG.read(ask.r, m.i); if (v === null) return; const a = ask; ask = null; a.res(v); }
    if (m.t === 'resign') resign(1);
    if (m.t === 'undo' && Number.isInteger(m.n) && m.n > undoN) undo(1);
  }
  let sentN = 0; // 最後に送った盤面の番号
  const askRemote = r => new Promise(res => { ask = { id: ++seq, r, res }; M.req = null; renderGame(); sendState(); });
  const asked = () => { if (G?.online?.role === 'host') queueState(); };
  const queueState = () => { if (S?.role === 'host' && S.phase === 'play' && !sendT) sendT = setTimeout(sendState, 90); };
  function sendState() {
    clearTimeout(sendT); sendT = null; if (!S || S.role !== 'host' || S.phase !== 'play' || !M.G || !G?.online) return;
    sentN = ++seq; send({ t: 'state', no: S.no, n: sentN, s: onEncode(M.G), un: +(undoAt(1) >= 0), f0: M.first0, ask: ask && { id: ask.id, r: ONG.reqEnc(ask.r) } });
  }
  /* ---- 1手戻る：p（0 親・1 子）が選んだばかりの1手の前まで、2人とも戻す ---- */
  /* 戻せるのは、いまも自分の番で、同じターンの中の手。自分のターンなら、間に相手が選んだもの（ブロック・トリガーなど）も、いっしょに戻す。相手のターンに選んだ手は、あとに相手が何も選んでいない時だけ。続けて UNDO_MAX 回まで（次の手を選ぶと、また最初から数える） */
  let back = { cfg: null, at: 0, n: 0 }; // 続けて戻した回数 n と、戻した所 at（それより後に手があれば、次の手を選んだということ）。cfg … どの試合か
  const backs = i => (back.cfg === M.cfg && i < back.at ? back.n : 0);
  const askNow = () => (ask ? 1 : M.req ? 0 : -1); // いま選んでいる人
  const undoAt = p => {
    if (!G?.online || G.over || G.online.ended || M.G?.winner !== null || askNow() !== p) return -1;
    const t = M.G.turn, i = M.log.findLastIndex(x => x[1] === 1 && x[2] === p), x = M.log[i];
    return i >= 0 && backs(i) < UNDO_MAX && x[3] === t && M.log.slice(i).every(y => y[2] === p || (t === p && y[3] === t)) ? i : -1;
  };
  const canUndo = () => !!S && S.phase === 'play' && !!G?.online && !G.over && !G.online.ended && (S.role === 'host' ? undoAt(0) >= 0 : !!G.online.un);
  function undo(p) {
    if (S?.role !== 'host' || S.phase !== 'play') return;
    const i = undoAt(p); if (i < 0) return;
    const nm = M.G.names[p]; ask = null; undoN = ++seq; back = { cfg: M.cfg, at: i, n: backs(i) + 1 }; startGame(M.cfg, M.log.slice(0, i));
    send({ t: 'undid', p }); undoCut(nm); queueState();
  }
  /* 押した時。子は、返事が来るまで続けて押せない */
  function askUndo() { if (!canUndo()) return; if (S.role === 'host') return undo(0); G.online.un = 0; send({ t: 'undo', n: lastN }); renderGame(); }
  /* 大きな表示（カットイン）を子にも出す */
  const sendCut = (k, d) => { const c = S?.role === 'host' && S.phase === 'play' && ONG.cutEnc(k, d); if (c) { sendState(); send({ t: 'cut', k, ...c }); } };
  /* 子 */
  function childMsg(m) {
    if (m.t === 'reject') { const w = onStr(m.why); leave(); return setErr(w); }
    if (m.t === 'cut') { if (S.phase === 'play') ONG.cutShow(m); return; }
    if (m.t === 'undid') { if (S.phase === 'play' && M.G && (m.p === 0 || m.p === 1)) undoCut(M.G.names[m.p]); return; }
    if (m.t !== 'state' || !Number.isInteger(m.n) || m.n <= lastN) return;
    const X = onDecode(m.s); if (!X) return; lastN = m.n; const no = onNo(m.no), next = S.phase === 'play' && !!S.no && no > S.no, first = S.phase === 'join' || !G?.online || next, back = S.phase === 'play' && !next; S.no = no; // back：開き直して戻ってきた ／ next：もう一度対戦が始まった
    if (first) { S.phase = 'play'; S.ag = S.agp = 0; S.pend = null; M.id++; Object.assign(M, { cfg: null, log: [], req: null, board: false, curtain: false, holder: null, hideWin: false, recd: false, peek: false, hide: false, aid: 0, done: 0 }); ONG.clear(); G = { mode: 'online', over: null, online: { role: 'child', me: 1, ended: '' } }; }
    if (!G?.online) return;
    M.G = X; G.online.un = m.un === 1; S.peer = X.names[0]; if (S.pend && !(m.ask && m.ask.id === S.pend.id) && (S.pend.t === 'ans' || X.winner !== null)) S.pend = null; // 答えが届いた
    M.first0 = m.f0 === 0 || m.f0 === 1 ? m.f0 : null;
    const id = m.ask && Number.isInteger(m.ask.id) ? m.ask.id : 0, r = id && id !== M.done ? reqDec(m.ask.r, X) : null;
    if (r) { if (M.aid !== id) { ONG.clear(); M.board = false; } M.aid = id; M.req = { r, res: a => { M.done = id; ONG.clear(); S.pend = { t: 'ans', id, i: ONG.pure(a) }; send(S.pend); renderGame(); } }; } else { M.req = null; ONG.clear(); }
    if (X.winner !== null && !G.over) { G.over = { winner: X.winner }; M.hideWin = false; }
    if (first) { toast(back ? 'とちゅうの対戦に戻りました' : '対戦を始めます'); if (!back) playStart('online'); show('game'); save(); } else renderGame();
  }
  /* 投了は、親に届くまで送り直す */
  const out = o => { if (o.t === 'resign' && S?.role === 'child') S.pend = o; return send(o); };
  return { active, again, mine: err => ONG.mine(err), send: out, resume, create, join, leave, canUndo, undo: askUndo, askRemote, asked, queueState, sendState, sendCut, waitingPeer: () => (S?.role === 'host' ? !!ask : !M.req), deckId: () => S?.deck?.id || '', deckName: () => S?.deck?.name || '', get state() { return S; }, get err() { return errMsg; }, clearErr() { errMsg = ''; } };
})();

/* ---- ルームの画面（16h-room.js）に渡すもの ---- */
const ON_NOTE = '';
function onLeft() { M.id++; M.G = G = null; }
