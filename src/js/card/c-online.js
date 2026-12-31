/* カードゲームの共通部分 — c-online.js：オンライン対戦のうち、カードゲーム（ほろ・にじ・おと）の部分：盤面の送り方・選ぶ場面・1手戻る
 * ルームの出入り・つなぎ直し・開き直した時・もう一度対戦の土台は shared/16v-online-core.js（バボカと共用）、通信とルームの画面は shared/16h-room.js、「あなたの番」の帯は 16i-clock.js
 *   ・ゲームを進めるのは親の端末だけ。子が選ぶ番は、選べるものを子に送って、答えを返してもらう
 *   ・時間制限はない（1手も、試合全体も）
 *   ・途中で消えた通信は送り直す：盤面には番号を付け、子は抜けに気づいたら親にたのむ（need）。子の答えは、親が受け取るまで送り直す
 *   ・アプリを開き直した時は、親の端末に控えた試合の設定と手の記録から、盤面を作り直す
 *   ・「1手戻る」：どちらも、自分の番の間だけ、自分の手を続けて6回まで戻せる（UNDO_MAX。子は親にたのむ）。戻すと2人の画面に「〇〇が1手戻った」と出す（16i-clock.js の undoCut）
 *   ・やりとりは Supabase Realtime の非公開チャンネル（そのルームの2人だけ）で、サーバーには残さない
 * 相手から届いたものは「データ」：番号や数字の形を確かめ、文字は esc() を通す
 * ゲームごとの部分（各ゲームの online.js）：盤面を送る形 onEncode・onDecode、選ぶ場面を読む reqDec、固定する onLock、下の ONG
 *   mine(err) 押した時の選択 / hello(S) 親に送る選択 / accept(m, S) 断る理由の文か、始める関数
 *   pure(a) 送る答え / read(r, i) 届いた答え（だめなら null） / reqEnc(r) 選ぶ場面を送る形 / cutEnc・cutShow 大きな表示 / clear() 選びかけを消す / say(t) ログに書く */
const ON_VER = 14; /* 送る内容を変えたら上げる（2人とも同じ版でないと始まらない） */
/* 盤面を送る・もどす時の共通部分（各ゲームの online.js の onEncode・onDecode が使う）。届いた数字と並びは、形を確かめてから使う（おかしければ throw → null） */
const onInt = (v, a, b) => { if (!Number.isInteger(v) || v < a || v > b) throw 0; return v; }, onArr = (a, n) => { if (!Array.isArray(a) || a.length > n) throw 0; return a; };
const onHead = X => ({ r: X.round, ph: X.phase, t: X.turn, f: X.first ?? 0, fr: X.fresh, w: X.winner, rs: X.reason, n: X.names, lg: X.log.slice(-60).map(x => [x.p, x.t, x.c]) });
const onBack = s => ({ round: onInt(s.r, 0, 999), phase: onStr(s.ph, 20), turn: onInt(s.t, 0, 1), first: onInt(s.f, 0, 1), fresh: s.fr, winner: s.w === 0 || s.w === 1 ? s.w : null, reason: onStr(s.rs, 80), names: onArr(s.n, 2).map(x => onStr(x, 12)), log: onArr(s.lg, 60).map(a => ({ p: a[0] === 0 || a[0] === 1 ? a[0] : -1, t: onStr(a[1]), c: Array.isArray(a[2]) ? a[2].slice(0, 60) : null })) });
const Online = (() => {
  let sendT = null, ask = null, undoN = 0; // undoN：最後に「1手戻る」をした時の番号（それより前の盤面を見て押したものは受けない）／ ask：子の返事を待っている選択 { id, r, res }
  const hosting = () => N.S?.role === 'host' && N.S.phase === 'play';
  /* 親の控え（onlineg）：試合の設定と手の記録。手が進んだ時だけ書く */
  const GK = 'onlineg'; let savedL = '';
  const N = makeOnline({
    ver: ON_VER, mv: () => MA.version, mine: err => ONG.mine(err), hello: S => ONG.hello(S),
    accept(m, S) { const go = ONG.accept(m, S); return typeof go === 'string' ? go : names => { ask = null; go(names); }; },
    resend: sendState, back() { if (N.S.pend) N.send(N.S.pend); }, beat() { if (N.S.pend) N.send(N.S.pend); }, pingMore: () => ({ n: sentN }),
    ping(m) { if (N.S.phase === 'play' && Number.isInteger(m.n) && m.n > N.lastN) N.send({ t: 'need' }); }, // 届いていない盤面がある
    clock() { const on = N.S?.phase === 'play' && !!G?.online && !G.over, mine = on && !!M.req; return { busy: !on || (N.S.role === 'host' && !mine && !ask), mine }; },
    clear() { clearTimeout(sendT); sendT = null; ask = null; },
    ended() { M.req = null; M.hideWin = false; M.id++; playTick(); },
    nameOf: p => M.G?.names[p], canUndo: host => (host ? undoAt(0) >= 0 : !!G.online.un), undo: () => undo(0),
    keep() {
      if (!M.cfg || !G?.online) return false; const k = N.S.topic + M.id + ':' + M.log.length; if (k !== savedL) { store.set(GK, { t: N.S.topic, cfg: M.cfg, log: M.log }); savedL = k; }
      return { lo: back.at, ln: back.cfg === M.cfg ? back.n : 0 };
    },
    forget() { savedL = ''; if (store.get(GK, null)) store.set(GK, null); },
    load: (m, k) => { const g = store.get(GK, null); return g?.t === k.topic && g.cfg && Array.isArray(g.log) && m.mv === MA.version ? g : null; },
    restore(g, m) { back = { cfg: g.cfg, at: onInt(m.lo, 0, 1e6), n: onInt(m.ln ?? 0, 0, UNDO_MAX) }; startGame(g.cfg, g.log); },
    hostMsg(m) {
      if (G.over) return;
      if (m.t === 'ans' && ask && m.id === ask.id) { const v = ONG.read(ask.r, m.i); if (v === null) return; const a = ask; ask = null; a.res(v); }
      if (m.t === 'resign') resign(1);
      if (m.t === 'undo' && Number.isInteger(m.n) && m.n > undoN) undo(1);
    },
    childMsg,
  });
  let sentN = 0; // 最後に送った盤面の番号
  const askRemote = r => new Promise(res => { ask = { id: ++N.seq, r, res }; M.req = null; renderGame(); sendState(); });
  const asked = () => { if (G?.online?.role === 'host') queueState(); };
  const queueState = () => { if (hosting() && !sendT) sendT = setTimeout(sendState, 90); };
  function sendState() {
    clearTimeout(sendT); sendT = null; if (!hosting() || !M.G || !G?.online) return;
    sentN = ++N.seq; N.send({ t: 'state', no: N.S.no, n: sentN, s: onEncode(M.G), un: +(undoAt(1) >= 0), f0: M.first0, ask: ask && { id: ask.id, r: ONG.reqEnc(ask.r) } });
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
  function undo(p) {
    if (!hosting()) return;
    const i = undoAt(p); if (i < 0) return;
    const nm = M.G.names[p]; ask = null; undoN = ++N.seq; back = { cfg: M.cfg, at: i, n: backs(i) + 1 }; startGame(M.cfg, M.log.slice(0, i));
    N.send({ t: 'undid', p }); undoCut(nm); queueState();
  }
  /* 大きな表示（カットイン）を子にも出す */
  const sendCut = (k, d) => { const c = hosting() && ONG.cutEnc(k, d); if (c) { sendState(); N.send({ t: 'cut', k, ...c }); } };
  /* 子 */
  function childMsg(m) {
    if (m.t === 'cut') { if (N.S.phase === 'play') ONG.cutShow(m); return; }
    if (m.t !== 'state' || !Number.isInteger(m.n) || m.n <= N.lastN) return;
    const X = onDecode(m.s); if (!X) return; N.lastN = m.n; const no = onNo(m.no), next = N.S.phase === 'play' && !!N.S.no && no > N.S.no, first = N.S.phase === 'join' || !G?.online || next, back = N.S.phase === 'play' && !next; N.S.no = no; // back：開き直して戻ってきた ／ next：もう一度対戦が始まった
    if (first) { N.S.phase = 'play'; N.S.ag = N.S.agp = 0; N.S.pend = null; M.id++; Object.assign(M, { cfg: null, log: [], req: null, board: false, curtain: false, holder: null, hideWin: false, recd: false, peek: false, hide: false, aid: 0, done: 0 }); ONG.clear(); G = { mode: 'online', over: null, online: { role: 'child', me: 1, ended: '' } }; }
    if (!G?.online) return;
    M.G = X; G.online.un = m.un === 1; N.S.peer = X.names[0]; if (N.S.pend && !(m.ask && m.ask.id === N.S.pend.id) && (N.S.pend.t === 'ans' || X.winner !== null)) N.S.pend = null; // 答えが届いた
    M.first0 = m.f0 === 0 || m.f0 === 1 ? m.f0 : null;
    const id = m.ask && Number.isInteger(m.ask.id) ? m.ask.id : 0, r = id && id !== M.done ? reqDec(m.ask.r, X) : null;
    if (r) { if (M.aid !== id) { ONG.clear(); M.board = false; } M.aid = id; M.req = { r, res: a => { M.done = id; ONG.clear(); N.S.pend = { t: 'ans', id, i: ONG.pure(a) }; N.send(N.S.pend); renderGame(); } }; } else { M.req = null; ONG.clear(); }
    if (X.winner !== null && !G.over) { G.over = { winner: X.winner }; M.hideWin = false; }
    if (first) { toast(back ? 'とちゅうの対戦に戻りました' : '対戦を始めます'); if (!back) playStart('online'); show('game'); N.save(); } else renderGame();
  }
  /* 投了は、親に届くまで送り直す */
  const out = o => { if (o.t === 'resign' && N.S?.role === 'child') N.S.pend = o; return N.send(o); };
  return Object.assign(N.api, { send: out, askRemote, asked, queueState, sendState, sendCut, waitingPeer: () => (N.S?.role === 'host' ? !!ask : !M.req), deckId: () => N.S?.deck?.id || '', deckName: () => N.S?.deck?.name || '' });
})();

/* ---- ルームの画面（16h-room.js）に渡すもの ---- */
const ON_NOTE = '';
function onLeft() { M.id++; M.G = G = null; }
