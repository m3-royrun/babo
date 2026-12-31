/* 全部のゲームで共用 — 16v-online-core.js：オンライン対戦の土台（makeOnline）
 *   ・ルームを作る／参加する／出る、つなぎ直し、相手の通信が切れた時の見はり、開き直した時に戻る、「もう一度対戦」の約束ごと
 *   ・盤面の送り方・選ぶ場面・「1手戻る」の中身は、ゲームの作りがちがうので、使う側が持つ（ばぼは 16c-online.js、ほろ・にじ・おとは card/c-online.js）
 *   ・通信（RT）とルームの画面は 16h-room.js、「あなたの番」の帯は 16i-clock.js
 * 相手から届いたものは「データ」：番号や数字の形を確かめ、文字は onStr() と esc() を通す
 *
 * 返り値 N … N.S（いまのルーム。なければ null）・N.seq（送る番号）・N.lastN（子：最後に受け取った盤面の番号）と、下の関数。N.api が、そのまま Online の土台になる
 *   S = { role: 'host'|'child', phase: 'creating'|'wait'|'join'|'play'|'end', code, topic, name, peer, no（何試合目か）, ag・agp（もう一度を押した：自分・相手）,
 *         net: 'ok'|'re', away（相手が切れている）, quiet, out（切れている時間）, rt, …使うデッキなど }
 * H … ゲームごとの部分：
 *   ver … やりとりの形の版 ／ mv() … マスタの版 ／ mine(err) … 押した時の選択（だめなら err に理由） ／ hello(S) … 親に送る選択
 *   accept(m, S) … 親：届いた選択を確かめる。断る理由の文か、始める関数 (names) => {}
 *   resend() … 親：いまの盤面を送り直す ／ back() … 子：つながり直した時 ／ hi() … 親：始まる合図 ／ ping(m) … 子：合図が届いた時 ／ pingMore() … 親の合図に足すもの
 *   hostMsg(m)・childMsg(m) … そのほかの届いたもの ／ sec()・beat() … 対戦中に1秒・2秒ごと ／ clock() … { busy, mine }
 *   ended() … 相手が抜けて終わった時の片づけ ／ clear() … ルームを出る時の片づけ ／ canUndo()・undo() … 親が戻す ／ nameOf(p)
 *   keep() … 親の盤面を控える（いま控えられなければ false。足すものがあれば返す） ／ forget() … 控えを消す ／ load(m) … 親の控えを読む（なければ null） ／ restore(控え, m) … 盤面を戻す
 *   old(m) … 前の版の控えの形を S に ／ watchOver … 決着のあとも、相手が切れていないか見はる */
const ON_QUIET_MS = 12 * 1000 /* なにも届かなければ「相手の通信が切れた」とみなす時間（合図は4秒ごと。2回続けて届かなくても、まだ待つ） */,
  ON_BACK_MS = 3 * 60 * 1000; /* 戻るのを待つ時間 */
/* 相手から来た文字：タグや属性に入り込めない形にしてから使う（全角に置きかえる） */
const onStr = (s, n = 200) =>
  String(s ?? '')
    .replace(/[<>"`]/g, c => ({ '<': '＜', '>': '＞', '"': '＂', '`': '｀' })[c])
    .slice(0, n);
const onNo = v => (Number.isInteger(v) && v > 0 && v < 1000 ? v : 1); /* 何試合目か */
/* 相手の名前など、短い文字 */
const onClean = (v, d) =>
  String(v || '')
    .replace(/[\u0000-\u001f\u007f<>"`]/g, '')
    .trim()
    .slice(0, 12) || d;

function makeOnline(H) {
  const SK = 'online',
    PRE = CFG.game ? CFG.game + '_' : '' /* 関数の名前の頭 */,
    TOPIC = (CFG.game || 'babo') + '-room:';
  let S = null,
    timer = null,
    tick = 0,
    errMsg = '';
  const okTopic = t => typeof t === 'string' && t.startsWith(TOPIC) && /^[a-z]+-room:[0-9a-f-]{36}$/.test(t),
    okCode = c => /^[A-HJ-NP-Z2-9]{6}$/.test(c),
    uid = () => SB.session?.uid || '';
  const active = () => !!S && S.phase !== 'end';
  const send = o => (S && S.rt ? S.rt.send(o) : false);
  const setErr = m => {
    errMsg = m || '';
    onlineSetup();
  };
  const redraw = () => view === 'game' && renderGame();
  const played = () => !!G && !!G.online && !G.over && !G.online.ended;
  /* 対戦中にどちらかの通信が切れているか */
  const paused = () => !!S && S.phase === 'play' && (S.net === 're' || !!S.away) && (!G?.online || played());

  /* ---- つなぐ・つなぎ直す ---- */
  const connect = topic => {
    const s = S;
    return RT.open(topic, { msg: m => S === s && onMsg(m), down: () => S === s && relink() });
  };
  let wake = null; /* つなぎ直しの待ち時間を切り上げる */
  /* 自分の通信が切れた：つながるまで繰り返す */
  async function relink() {
    const s = S;
    if (!s || s.phase === 'end' || s.net === 're') return;
    s.rt?.close();
    s.rt = null;
    s.net = 're';
    bar();
    for (let n = 0, denied = 0; S === s && s.phase !== 'end'; n++) {
      try {
        const rt = await connect(s.topic);
        if (S !== s || s.phase === 'end') return rt.close();
        s.rt = rt;
        s.net = 'ok';
        s.quiet = 0;
        if (!s.away) s.out = 0;
        if (s.phase === 'join') hello();
        else if (s.phase === 'play') {
          send({ t: 'back' });
          s.role === 'host' ? H.resend() : H.back?.();
        }
        bar();
        return onlineSetup();
      } catch (e) {
        if (S !== s || s.phase === 'end') return;
        /* 何度も断られる時は、ルームがもうない（相手が待つのをやめた・退出した） */
        if (e?.denied && ++denied >= 4) return end(s.phase === 'play' ? 'ルームがなくなったため、対戦は終わりました' : 'ルームがなくなりました');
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
    if (S.net === 're') wake?.();
    else S.rt?.check();
  }
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && recheck());
  addEventListener('online', recheck);
  addEventListener('pageshow', e => e.persisted && recheck());
  /* 通信が切れている間のお知らせ（画面の上に出す） */
  const bar = () =>
    netBarPaint(
      paused() && {
        re: S.net === 're',
        peer: S.peer,
        left: ON_BACK_MS - (S.out || 0),
        leave() {
          leave();
          if (played()) G.online.ended = 'あなたが退出しました';
          view === 'game' ? renderGame() : view === 'play' && renderSetup();
        },
      },
    );
  /* 「あなたの番／相手の番」（描くのは 16i-clock.js） */
  const paint = () => clockPaint({ stop: paused(), ...H.clock() });
  let lastTick = Date.now();
  setInterval(() => {
    const now = Date.now(),
      dt = now - lastTick;
    lastTick = now;
    if (S?.phase === 'play') {
      if (dt > 5000) recheck(); /* アプリが裏にいて止まっていた */
      else if (H.watchOver || !G?.online || played()) {
        S.quiet = (S.quiet || 0) + dt;
        if (!S.away && S.quiet > ON_QUIET_MS) S.away = true;
        /* 相手が静かな時は、自分の通信が切れていないかも確かめる */
        if (S.away) S.rt?.check();
        S.out = S.net === 're' || S.away ? (S.out || 0) + dt : 0;
        if (S.out >= ON_BACK_MS) {
          send({ t: 'bye', lost: 1 });
          end(S.net === 're' ? '通信が戻らなかったため、対戦は終わりました' : '相手の通信が戻らなかったため、対戦は終わりました');
        }
      }
      bar();
    }
    paint();
  }, 250);

  /* ---- 開き直した時に戻れるように、この端末に控えておく（ルームの情報はここ。親の盤面は H.keep） ---- */
  function forget() {
    if (store.get(SK, null)) store.set(SK, null);
    H.forget();
  }
  function save(closed) {
    if (!S || !(S.phase === 'wait' || S.phase === 'play')) return;
    if (S.phase === 'play' && G?.online && !played()) return forget();
    const more = S.phase === 'play' && S.role === 'host' ? H.keep() : null;
    if (more === false) return;
    const { rt, pend, ...s } = S;
    store.set(SK, { uid: uid(), at: Date.now(), closed: !!closed, mv: H.mv(), S: s, play: PLAY?.mode === 'online' && !PLAY.done ? PLAY.id : null, ...more });
  }
  /* アプリを開いた時：とちゅうの対戦（待っているルーム）があれば戻る */
  async function resume() {
    const m = store.get(SK, null);
    if (!m || CFG.app === 'admin' || S) return;
    const k = m.S || H.old?.(m) || {},
      host = k.role === 'host',
      play = k.phase === 'play';
    if (m.uid !== uid() || !okTopic(k.topic) || !(host || k.role === 'child') || !(play || (host && k.phase === 'wait')) || !(Date.now() - m.at < (play ? 10 : 30) * 60000)) return forget();
    /* ほかのタブで対戦中かもしれない時は、少し待って確かめる（動いていれば2秒ごとに at が新しくなる） */
    if (!m.closed && Date.now() - m.at < 6000) {
      await new Promise(r => setTimeout(r, 5000));
      const n = store.get(SK, null);
      if (!n || n.at !== m.at || active() || view === 'game') return;
    }
    const sv = host && play ? await H.load(m, k) : null;
    if (host && play && !sv) return forget();
    if (active()) return;
    S = { ...k, net: 'ok', quiet: 0, out: 0, away: play }; /* 相手の様子がわかるまでは、待っている扱い */
    N.lastN = 0;
    const md = document.querySelector('[name=mode][value=online]');
    if (md) md.checked = true;
    if (play) PLAY = typeof m.play === 'string' ? { id: m.play, mode: 'online', done: false } : null;
    if (sv) {
      H.restore(sv, m);
      show('game');
      toast('とちゅうの対戦に戻りました');
    }
    startTimer();
    relink();
    if (view !== 'game') renderSetup();
  }
  /* アプリを閉じた・読み込み直した：対戦の途中なら、開き直して戻れるようにしておく */
  addEventListener('pagehide', () => {
    if (!active()) return;
    if (S.phase === 'wait' || (S.phase === 'play' && (!G?.online || played()))) {
      save(true);
      send({ t: 'away' });
    } else send({ t: 'bye' });
  });

  function startTimer() {
    clearInterval(timer);
    tick = 0;
    timer = setInterval(() => {
      if (!active()) return;
      if (S.phase === 'play') H.sec?.();
      if (++tick % 2) return;
      save();
      if (S.phase === 'play') {
        if (tick % 4 === 0) send({ t: 'ping', ...(S.role === 'host' && H.pingMore?.()) }); /* 合図は4秒ごと（Realtime の通信の回数をへらす） */
        H.beat?.();
        agTell();
      }
      if (S.phase === 'join') {
        if (Date.now() - S.since > ON_BACK_MS) {
          leave();
          return setErr('ルームの相手が見つかりませんでした。ルームIDを確かめてください');
        }
        hello(); /* はじめの挨拶は、親から返事が来るまで送りなおす */
      }
    }, 1000);
  }

  /* ---- ルームに入る・出る ---- */
  async function open(role, code, rpc) {
    if (active()) return;
    setErr('');
    const d = H.mine(setErr);
    if (!d) return;
    const me = (S = { role, phase: 'creating', ...d, name: onClean($('#sn0')?.value, (ME?.display_name || ME?.login_id || 'あなた').slice(0, 12)), code, net: 'ok', quiet: 0, out: 0, since: Date.now() });
    onlineSetup();
    try {
      const r = await rpc();
      if (!okTopic(r.topic)) throw new Error('bad');
      me.code = r.code || code;
      me.topic = r.topic;
      if (S !== me) return;
      me.rt = await connect(me.topic);
      if (S !== me) return void me.rt.close();
      me.phase = role === 'host' ? 'wait' : 'join';
      me.since = Date.now();
      N.lastN = 0;
      startTimer();
      save();
      if (role === 'child') hello();
      onlineSetup();
    } catch (e) {
      if (S === me) {
        me.rt?.close();
        S = null;
      }
      const m = String(e?.message || '');
      setErr(
        e?.code === 'offline'
          ? '通信できません。電波のよいところでもう一度試してください'
          : /could not find/i.test(m)
            ? 'オンライン対戦はまだ準備中です'
            : /own room/.test(m)
              ? '自分で作ったルームには参加できません'
              : /full/.test(m)
                ? 'このルームはもう対戦相手が決まっています'
                : /not found/.test(m)
                  ? 'ルームが見つかりません（IDがちがうか、作ってから30分たっています）'
                  : role === 'host'
                    ? 'ルームを作れませんでした'
                    : 'ルームに参加できませんでした',
      );
    }
  }
  const create = () =>
    open('host', '', async () => {
      const r = await SB.rpc(PRE + 'create_room', {}),
        x = Array.isArray(r) ? r[0] : r;
      if (!x || !okCode(x.code)) throw new Error('bad');
      return x;
    });
  const join = () => {
    if (active()) return;
    const code = onCodeNorm($('#oncode').value);
    if (!okCode(code)) return setErr('ルームIDは6文字です（英大文字と数字）');
    return open('child', code, async () => ({ topic: await SB.rpc(PRE + 'join_room', { p_code: code }) }));
  };
  const hello = () => send({ t: 'hello', v: H.ver, mv: H.mv(), name: S.name, ...H.hello(S) });
  function cleanup() {
    clearInterval(timer);
    timer = null;
    S?.rt?.close();
    if (S?.topic) SB.rpc(PRE + 'close_room', { p_topic: S.topic }).catch(() => {});
    H.clear();
    forget();
    wake?.();
    bar();
  }
  /* 対戦の終わり（切断・相手の退出）。すでに勝ち負けがついていれば、そのまま */
  function end(why) {
    if (!active()) return;
    const play = S.phase === 'play' && !!G?.online;
    S.phase = 'end';
    cleanup();
    if (!play) setErr(why);
    else if (!G.over) {
      G.online.ended = why;
      H.ended();
      if (view === 'game') renderGame();
      else toast(why);
    } else redraw(); /* 決着のあとに相手が退出した：「もう一度」を消す */
    onlineSetup();
  }
  /* 自分からルームを出る。fin …「対戦終了」 */
  function leave(fin) {
    if (!S) return;
    if (S.phase !== 'end') {
      send({ t: 'bye', ...(fin ? { fin: 1 } : {}) });
      S.phase = 'end';
      cleanup();
    }
    S = null;
    onlineSetup();
  }

  /* ---- 届いたもの ---- */
  function onMsg(m) {
    if (!active() || !m || typeof m.t !== 'string') return;
    const host = S.role === 'host';
    /* 相手がアプリを閉じた（開き直すかもしれないので待つ） */
    if (m.t === 'away') {
      if (S.phase === 'play') S.away = true;
      return bar();
    }
    S.quiet = 0;
    if (S.away) {
      S.away = false;
      S.out = 0;
      bar();
      if (host && !['bye', 'back', 'need'].includes(m.t)) H.resend();
      if (played() && m.t !== 'bye') toast('通信が戻りました');
    }
    if (m.t === 'ping') return host ? undefined : H.ping?.(m);
    if (m.t === 'back' || m.t === 'need') return host ? H.resend() : undefined;
    if (m.t === 'bye') {
      /* 親：対戦が始まる前に子が抜けた時は、そのまま次の相手を待つ */
      if (host && S.phase === 'wait') return;
      return end(S.phase !== 'play' ? '相手がルームを閉じました' : m.lost ? '通信が戻らなかったため、対戦は終わりました' : m.fin ? '相手が対戦を終了しました' : '相手が退出しました');
    }
    if (m.t === 'again' || m.t === 'againNo') return gotAgain(m);
    if (host) return m.t === 'hello' ? gotHello(m) : S.phase === 'play' && G?.online ? H.hostMsg(m) : undefined;
    if (m.t === 'reject') {
      const why = onStr(m.why) || 'ルームに入れませんでした';
      leave();
      return setErr(why);
    }
    if (m.t === 'undid') return S.phase === 'play' && G?.online && (m.p === 0 || m.p === 1) ? undoCut(H.nameOf(m.p)) : undefined;
    return H.childMsg(m);
  }
  function gotHello(m) {
    /* はじめの盤面が届いていなかった・ルームIDを入れ直して戻ってきた */
    if (S.phase === 'play' && G?.online && m.v === H.ver) {
      H.hi?.();
      return H.resend();
    }
    if (S.phase !== 'wait') return;
    const no = why => send({ t: 'reject', why });
    if (m.v !== H.ver) return no('アプリの版がちがいます。2人ともアプリを開き直してください');
    if (m.mv !== H.mv()) return no('カード情報の版がちがいます。2人ともアプリを開き直してください');
    const go = H.accept(m, S);
    if (typeof go === 'string') return no(go);
    S.peer = onClean(m.name, '相手');
    S.phase = 'play';
    S.no = 1;
    S.ag = S.agp = 0;
    toast(`${S.peer} さんが参加しました`);
    H.hi?.();
    begin(go);
  }
  function begin(go) {
    go([S.name, S.peer]);
    playStart('online');
    show('game');
    H.resend();
    save();
  }

  /* ---- もう一度対戦：押したことを、始まるまで送り続ける（子は、使うデッキ・機士もいっしょに） ---- */
  let agm = null; /* 親：子から届いた「もう一度」 */
  const agTell = () => {
    if (S?.phase === 'play' && S.ag && G?.over) send({ t: 'again', no: S.no, ...(S.role === 'child' ? H.hello(S) : {}) });
  };
  /* d … 選び直したもの（同じなら省く） */
  function again(d) {
    if (S?.phase !== 'play' || !G?.online || !G.over || S.ag) return;
    if (d) Object.assign(S, d);
    S.ag = 1;
    agTell();
    agGo();
    redraw();
  }
  function gotAgain(m) {
    if (S.phase !== 'play' || !G?.online || !G.over || m.no !== S.no) return;
    if (m.t === 'againNo') {
      if (S.role !== 'child') return;
      S.ag = 0;
      toast(onStr(m.why) || 'このデッキでは始められませんでした。選び直してください');
      return redraw();
    }
    const first = !S.agp;
    S.agp = 1;
    if (S.role === 'host') agm = m;
    if (first && !S.ag) toast(`${S.peer} さんが、もう一度対戦したいそうです`);
    agGo();
    if (first) redraw();
  }
  /* 親：2人ともそろったら、次の試合を始める */
  function agGo() {
    if (S.role !== 'host' || !S.ag || !agm) return;
    const go = H.accept(agm, S);
    agm = null;
    if (typeof go === 'string') {
      S.agp = 0;
      return void send({ t: 'againNo', no: S.no, why: go });
    }
    S.no++;
    S.ag = S.agp = 0;
    begin(go);
  }

  /* ---- 1手戻る：押した時。子は親にたのみ、返事が来るまで続けて押せない ---- */
  const canUndo = () => !!S && S.phase === 'play' && played() && H.canUndo(S.role === 'host');
  function undo() {
    if (!canUndo()) return;
    if (S.role === 'host') return H.undo();
    if (!send({ t: 'undo', n: N.lastN })) return toast('通信が戻るまで待ってください');
    G.online.un = 0;
    renderGame();
  }

  const api = {
    active,
    again,
    mine: err => H.mine(err),
    send,
    create,
    join,
    leave,
    resume,
    canUndo,
    undo,
    paint,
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
  const N = {
    seq: Date.now() /* 親がアプリを開き直しても、前より大きい番号から始まるように */,
    lastN: 0,
    get S() {
      return S;
    },
    send,
    save,
    forget,
    played,
    paused,
    api,
  };
  return N;
}
