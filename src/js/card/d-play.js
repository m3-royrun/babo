/* デッキを組むカードゲームの共通部分 — d-play.js：対戦の準備・決着・メニュー */
const OPT = Object.assign({ lv: '1', fst: '', sp: '1', face: 0 }, store.get('opt', {}));
function renderSetup() {
  const L = sortedDecks(), any = DECKS.length > 1, opts = (any ? `<option value="${RANDOM}">ランダム（登録してあるデッキから）</option>` : '') + L.map(d => `<option value="${esc(d.id)}">${esc(d.name)}${deckCheck(d).errs.length ? '（未完成）' : ''}</option>`).join('');
  const last = store.get('lastDecks', []), m = modeNow(), X = MODES[m], nm = store.get('vbsim.pnames', ['', '']);
  [0, 1].forEach(k => {
    const e = $('#sd' + k), v = e.value || last[k]; e.innerHTML = opts; e.value = L.some(d => d.id === v) || (v === RANDOM && any) ? v : any ? RANDOM : L[0]?.id || '';
    $(`#sd${k}l`).textContent = X.label[k] + 'のデッキ';
    const n = $('#sn' + k); n.placeholder = k === 0 && ['cpu', 'gaunt', 'online'].includes(m) ? myName0() : X.names[k]; if (document.activeElement !== n) n.value = nm[k] || '';
  });
  $('#lvw').hidden = m !== 'cpu'; $('#fsw').hidden = m === 'online'; lvInit(); $('#slv').value = OPT.lv; $('#ssp').value = OPT.sp;
  $('#sfst').innerHTML = `<option value="">ランダム</option><option value="0">${X.names[0]}</option><option value="1">${X.names[1]}</option>`; $('#sfst').value = OPT.fst;
  $('#resume').innerHTML = G && !G.over && !G.online?.ended ? '<button data-view="game">対戦中の試合に戻る</button>' : store.get('game', null) ? '<button id="regame">途中の試合を再開</button>' : '';
  onlineSetup();
}
for (const [id, k] of [['#slv', 'lv'], ['#sfst', 'fst'], ['#ssp', 'sp']]) $(id).addEventListener('change', e => { OPT[k] = e.target.value; store.set('opt', OPT); });
function pickDeck(v) {
  if (v !== RANDOM) return DECKS.find(d => d.id === v) || null;
  const pool = DECKS.filter(d => !deckCheck(d).errs.length); return pool.length ? pool[(Math.random() * pool.length) | 0] : null;
}
const newSeed = () => (Math.random() * 2 ** 32) >>> 0, newGid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8), pickFirst = f => (f === '' ? (Math.random() < 0.5 ? 0 : 1) : +f);
function makeCfg(mode, d0, d1, names, first) {
  const ids = [...new Set([...Object.keys(d0.cards), ...Object.keys(d1.cards)])];
  return { v: 3, gid: newGid(), mode, lv: OPT.lv, seed: newSeed(), first: pickFirst(first), decks: [{ ...d0.cards }, { ...d1.cards }], did: [d0.id, d1.id], dn: [d0.name, d1.name], names, cards: ids.map(i => cardLine(card(i))) };
}
function startFrom(sel, mode, nm, gt) { // gt … 勝ち抜きバトルの状態（16j-gaunt.js）。 うまくいかない理由（文）を返す
  const d = sel.map(pickDeck);
  if (!d[0] || !d[1]) return sel.includes(RANDOM) ? 'ランダムで選べる、50枚そろったデッキがありません' : 'デッキを選んでください';
  for (const x of d) { const k = deckCheck(x); if (k.errs.length) return `「${x.name}」は構築条件を満たしていません：${k.errs.join('、')}`; }
  startGame({ ...makeCfg(mode, d[0], d[1], [0, 1].map(k => nm[k] || (k === 0 && mode === 'cpu' ? myName0() : MODES[mode].names[k])), OPT.fst), ...(gt ? { gt, lv: LV_TOP } : {}), from: { sel, nm } }); playStart(mode);
  if (sel[0] === RANDOM && mode === 'cpu') toast(`あなたのデッキ：${d[0].name}`);
  return '';
}
$('#sgo').addEventListener('click', () => {
  if (Online.active()) Online.leave(); if (gtOn()) return gtGo();
  const nm = [0, 1].map(k => $('#sn' + k).value.replace(/[<>"`]/g, '').trim()), sel = [$('#sd0').value, $('#sd1').value]; store.set('vbsim.pnames', nm); store.set('lastDecks', sel);
  const e = startFrom(sel, modeNow(), nm); $('#serr').textContent = e; if (!e) show('game');
});
const wait = ms => new Promise(r => setTimeout(r, ms * +OPT.sp));
const isDuo = () => !!G && G.mode === 'duo';
function finish() {
  G.over = { winner: M.G.winner }; M.req = null; M.hideWin = false; if (!G.online && !G.tut) { store.set('game', null); learnSend(); }
  if (!G.tut) playTick(); renderGame(); Online.sendState();
}
function resign(p) { const X = M.G; M.id++; X.winner = 1 - p; X.reason = `${X.names[p]}が投了した`; X.phase = '決着'; X.say(X.reason); finish(); }
const answer = o => { const q = M.req; if (!q) return; const i = q.r.opts.indexOf(o); if (i < 0) return; M.req = null; M.curtain = false; M.holder = q.r.p; q.res(i); };
const selOpts = () => (M.req && M.sel ? M.req.r.opts.filter(o => okey(o) === M.sel) : []);

/* 手札を必ず画面に収める：入りきらないときは、同じ幅ずつ重ねる */
function fitHand() {
  document.querySelectorAll('#game .hh, #game .picks').forEach(h => {
    const cs = [...h.children]; if (!cs.length) return;
    const W = h.clientWidth - 6, w = cs[0].offsetWidth, n = cs.length, step = n > 1 ? Math.min(w + 5, (W - w) / (n - 1)) : 0;
    cs.forEach((c, i) => (c.style.marginLeft = i ? step - w + 'px' : '0'));
  });
}
/* メニューの真ん中に出すもの（c-play.js の menuDlg） */
const menuMid = () => `\n<b>ログ</b><div class="hlog hlb" id="glog">${logH(400) || '<div>まだありません</div>'}</div>`;
const infoDlg = id => { const c = gameCard(id); if (c) cardDlg(c); };
Object.assign(GACT, {
  zinfo: b => zoneDlg(b.dataset.z),
  mok() { const r = M.req?.r, o = r && r.opts.find(o => okey(o) === M.ms[0]); if (!o || !msOk(r)) return; M.plan = Object.assign(M.ms.slice(1), { act: r.act }); answer(o); }, // まとめて選んだ時（ほろるーむ）
  again() { if (G.tut) return Tutor.start(); if (G.gt) return gtNext(); const f = M.cfg.from, m = M.cfg.mode; if (!f || startFrom(f.sel, m, f.nm)) { startGame({ ...M.cfg, gid: newGid(), seed: newSeed(), first: pickFirst(OPT.fst) }); playStart(m); } renderGame(); },
});
let dragged = false;

/* ========== 対戦画面（ほろるーむ・にじるーむで同じ部分。ゲームごとの値は play.js の PL） ========== */
function startGame(cfg, log = []) {
  const id = ++M.id, db = Object.fromEntries(cfg.cards.map(parseCardLine).map(c => [c.id, c])), rep = log.slice();
  Object.assign(M, { cfg, log: [], req: null, sel: null, holder: cfg.first, curtain: false, peek: false, hide: false, hideWin: false, recd: false, first0: cfg.first });
  G = { mode: cfg.mode, tut: !!cfg.tut, gt: cfg.gt || null, over: null, online: cfg.mode === 'online' ? { role: 'host', me: 0, ended: '' } : null };
  const live = () => id === M.id, never = new Promise(() => {});
  const io = {
    async ask(r) {
      if (!live()) return never;
      if (rep.length) { const x = rep.shift(); M.log.push(x); M.holder = r.p; return x[0]; }
      let i; const cpu = cfg.mode === 'cpu' && r.p === 1;
      if (cpu) { renderGame(); const ms = PL.slow.includes(r.act) ? 450 : PL.fast; if (cfg.tut) { await wait(ms); if (!live()) return never; i = await Tutor.cpu(r); } else i = await cpuAnswer(cfg, r, ms, live); }
      else if (cfg.tut) i = await Tutor.ask(r);
      else if (G.online && r.p === 1) i = await Online.askRemote(r);
      else i = await new Promise(res => { M.req = { r, res }; M.sel = null; M.board = false; M.curtain = cfg.mode === 'duo' && M.holder !== r.p; keepGame(); Online.asked(); renderGame(); });
      if (!live()) return never;
      M.req = null; M.sel = null; M.log.push([i, cpu ? 0 : PL.more?.(r) ? 2 : 1]); keepGame(); return i;
    },
    async ev(k, d) {
      if (!live()) return never; if (rep.length) return;
      if (k === 'over') return finish();
      renderGame(); if (CUT_MS[k]) { cutin(k, d); Online.sendCut(k, d); }
      if (k === 'note') { toast(trN(d.m)); Online.sendCut(k, d); }
      await wait(CUT_MS[k] || PL.ev[k] || 60);
      if (!live()) return never;
    },
  };
  M.G = new Game(cfg, db, io); if (cfg.tut) Tutor.prep(M.G);
  M.G.play().catch(e => { console.error(e); ERRLOG.push(String(e?.message || e)); if (!live()) return; if (!cfg.tut) store.set('game', null); M.id++; M.G = G = null; show('play'); toast('試合を続けられませんでした。もう一度始めてください'); });
}
/* 上の帯 */
const sbH = (up, bot) => {
  const X = M.G, now = p => (X.turn === p && X.round && !G.over ? 'now' : ''), pn = p => `${X.round ? `<i class="fst">${X.first === p ? '先' : '後'}</i>` : ''}${esc(X.names[p])}`;
  return `<div class="sb"><button class="menu" data-g="menu" aria-label="メニュー">≡</button><div class="pn ${now(up)}">${pn(up)}</div><div class="mid"><b>${X.round ? `${PL.turn}${X.round}` : '準備'}</b>${G.over ? '試合終了' : esc(PL.sub(X))}</div><div class="pn r ${now(bot)}">${pn(bot)}</div><button class="lgb" data-g="log">ログ</button></div>`;
};
/* 決着・対戦終了の大きな表示 */
function winH() {
  if (M.hideWin) return '';
  if (G.online?.ended) return `<div class="winov" role="dialog" aria-label="対戦終了"><div class="wincard"><span class="wt">対戦終了</span><b>${esc(G.online.ended)}</b><div class="btns"><button class="hot" data-g="exit">ホームへ戻る</button><button data-g="seeboard">盤面を見る</button></div></div></div>`;
  if (!G.over) return '';
  const X = M.G, w = G.over.winner, msg = `<span class="wt">試合終了</span><b>${esc(X.names[w])}の勝利！</b><span class="ws">${esc(X.reason)}・${X.round}${PL.turn}</span>${gtMsg()}`;
  return `<div class="winov" role="dialog" aria-label="${esc(X.names[w])}の勝利"><div class="wincard">${isDuo() && OPT.face ? `<div class="wflip">${msg}</div>` : ''}${msg}<div class="btns">${againH()}<button data-g="exit"${G.online ? ' class="hot"' : ''}>ホームへ戻る</button><button data-g="seeboard">盤面を見る</button>${G.mode === 'hot' || G.tut ? '' : `<button data-g="rec"${M.recd ? ' disabled' : ''}>${M.recd ? '記録しました' : '対戦記録に残す'}</button>`}${canUndo() ? '<button data-g="undo" class="undo">↶ 一手戻る</button>' : ''}</div></div></div>`;
}
/* 手札に新しく入ったカードを光らせる（増えた・減ったことがすぐわかるように）。描きなおしても続きから動く */
const HM = { g: null, seen: new Set(), n: [], at: new Map() };
function markHand(root) {
  const X = M.G, t = Date.now(), us = new Set(X.P.flatMap(P => P.hand.map(c => c.u))), n = X.P.map(P => P.hand.length), op = 1 - viewer();
  if (HM.g === X || (HM.on && G.online)) { us.forEach(u => HM.seen.has(u) || HM.at.set(u, t)); n.forEach((v, p) => v !== HM.n[p] && HM.at.set('n' + p, t)); } else HM.at.clear(); // 子の端末は、盤面が届くたびに新しい試合の形になる
  Object.assign(HM, { g: X, on: !!G.online, seen: us, n });
  const play = (b, k, cls) => { const at = HM.at.get(k); if (!b || at == null) return; if (t - at > 1600) return HM.at.delete(k); b.classList.add(cls); b.style.animationDelay = at - t + 'ms'; };
  root.querySelectorAll('.hh [data-h]').forEach(b => play(b, +b.dataset.h, 'newc')); play(root.querySelector('.ophand b'), 'n' + op, 'chg');
}
/* 選ぶ画面を、手札にかぶらない所に収める（手札は暗くしない・タップで詳細）。場所が足りない時は画面いっぱい */
function placePk(root = $('#game')) {
  const ov = root.querySelector('.pkov'), hh = root.querySelector('.hh'); if (!ov || !hh || !hh.querySelector('[data-h]')) return;
  let { left: a, top: b, right: c, bottom: d } = hh.getBoundingClientRect(); const W = innerWidth, H = innerHeight, side = a > W * .35;
  if (isDuo() && OPT.face && M.req?.r.p === 1) [a, b, c, d] = [W - c, H - d, W - a, H - b]; // 上下逆に出している時
  if (side ? a < 330 : b < 380) return;
  ov.classList.add('byhand'); ov.style[side ? 'paddingRight' : 'paddingBottom'] = (side ? W - a : H - b) + 8 + 'px';
  const q = [a - 2, b - 6, c + 2, d + 2].map(n => Math.round(n) + 'px');
  ov.style.clipPath = `polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,${q[0]} ${q[1]},${q[2]} ${q[1]},${q[2]} ${q[3]},${q[0]} ${q[3]},${q[0]} ${q[1]})`;
}
/* だれの操作か（CPU戦・オンラインでは出さない） */
const whoQ = r => (G.mode === 'cpu' || G.online ? '' : esc(M.G.names[r.p]) + '：');
/* 選ぶ画面の外わく（閉じるのは各ゲームの pickH） */
const pkOpen = (r, label, cls) => `<div class="winov pkov" role="dialog" aria-label="${label}"${isDuo() && OPT.face && r.p === 1 ? ' style="rotate:180deg"' : ''}><div class="pkcard${cls ? ' ' + cls : ''}">${clockHTML()}`;
/* 操作欄のうち、全ゲームで同じもの：対戦終了・決着・相手を待つ間・盤面を見ている間。ふつうの操作の時は空（続きは各ゲームの actH） */
function actTop(r) {
  const X = M.G;
  if (G.online?.ended) return `<div class="q">${esc(G.online.ended)}</div><div class="btns"><button class="hot" data-g="exit">ホームへ戻る</button></div>`;
  if (G.over) return `<div class="q">${esc(X.names[G.over.winner])}の勝ち（${esc(trN(X.reason))}）</div><div class="btns"><button class="hot" data-g="seewin">結果を見る</button><button data-g="exit">ホームへ戻る</button></div>`;
  if (!r || M.curtain) return `${recentH()}<div class="q opq"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>${G.online && Online.waitingPeer() ? `${esc(X.names[1 - G.online.me])} が考えています` : X.round ? `${PL.turn}${X.round}・${esc(X.phase)}` : 'じゅんび中'}</div>`;
  const big = bigPick(); return big || M.board ? `${big ? recentH() : ''}<div class="q">${esc(trN(r.text))}</div><div class="btns"><button class="hot" data-g="pick">選択に戻る</button></div>` : '';
}
/* 操作欄が大きくなって手札がかくれる時は、「盤面を見る」を足す（押すと操作欄をたたむ） */
function addFold(root) {
  const a = root.querySelector('.actbar'), b = a?.querySelector('.btns'), h = root.querySelector('.hh'); if (!b || !h?.children.length || b.querySelector('[data-g=board]')) return;
  const A = a.getBoundingClientRect(), H = h.getBoundingClientRect(); if (A.left >= H.right || A.top > H.top + H.height * .55) return;
  b.insertAdjacentHTML('beforeend', '<button data-g="board">盤面を見る</button>');
}
addEventListener('resize', () => { if (view === 'game' && M.G && !M.board && bigPick()) renderGame(); });
/* 選ぶ画面が出ている間と、盤面を見ている間の手札は、選ばずに詳細だけ出す */
for (const t of ['pointerdown', 'click']) $('#game').addEventListener(t, e => {
  const h = e.target.closest('.hh [data-h]'); if (!h || !M.G || !(M.board || bigPick())) return; e.stopPropagation();
  e.stopImmediatePropagation(); const c = t === 'click' && M.G.P.flatMap(P => P.hand).find(c => c.u === +h.dataset.h); if (c) infoDlg(c.id);
}, true);
function renderGame() {
  if (view !== 'game') return;
  const root = $('#game'), X = M.G;
  if (!X || !G) { root.innerHTML = '<div class="wrap"><p>試合がありません。</p><button data-view="play">ホームへ戻る</button></div>'; return; }
  if (PL.skip?.()) return;
  if (!G.tut) playTick(); if (G.online?.role === 'host') Online.queueState();
  const me = viewer(), op = 1 - me, shut = isDuo() && M.curtain, r = M.req?.r;
  const opn = G.over || (G.mode === 'cpu' && M.peek) || (G.mode === 'hot' && !M.hide);
  const pk = pickH(), pg = root.querySelector('.pkgrid,.splist'), py = pg?.scrollTop || 0;
  if (pk && !pg && $('.toast')) $('.toast').hidden = true; // 見出しに重ねない
  root.innerHTML = `<div class="tb ${isDuo() && OPT.face && me === 1 ? 'face' : ''}">${sbH(op, me)}<div class="ophand"><b>${esc(X.names[op])}の手札 ${X.P[op].hand.length}</b><div>${X.P[op].hand.slice().sort((a, b) => (opn ? cardOrd(X.d(a), X.d(b)) : 0)).map(c => (opn && c.id !== '?' ? `<button data-gi="${esc(c.id)}">${esc(trN(X.d(c).n))}</button>` : '<i></i>')).join('')}</div></div>
${boardH(op, true)}<div class="mid5">${PL.mid(X)}</div>${boardH(me, false)}
<div class="hh" aria-label="${esc(X.names[me])}の手札">${handH(me, !shut)}</div><div class="actbar ${r?.act === 'main' && !shut ? 'mainp' : ''}" aria-live="polite">${pk ? '' : clockHTML()}${actH()}</div>
<aside class="side"><b>ログ</b><div class="hlog">${logH(120)}</div></aside></div>${pk}${winH()}${switchH()}`;
  if (pk) root.querySelector('.pkgrid,.splist').scrollTop = py;
  fitHand(); scrollFix(root); if (r && !shut && !pk && !M.board) addFold(root); placePk(root); markHand(root); const sd = root.querySelector('.side'); if (sd) sd.scrollTop = sd.scrollHeight; X.fresh = null; logFill(); if (G.tut) Coach.draw();
}
/* 決着のあと、対戦記録に残す（自分＝下側から見た結果） */
function recThis() {
  if (M.recd || !G.over) return;
  const X = M.G, me = G.online ? viewer() : 0, on = !!G.online, c = M.cfg;
  const r = { id: 'r' + Date.now() + Math.random().toString(36).slice(2, 6), t: Date.now(), date: today(), deckId: on ? Online.deckId() : c.did[0], deckName: on ? Online.deckName() : c.dn[0], opp: on ? 'オンラインの相手' : c.dn[1], first: M.first0 === me, win: G.over.winner === me, name: X.names[1 - me], memo: `${CFG.name}・${X.round}${PL.turn}`, env: String(store.get('vbsim.lastEnv', '') || '') };
  RECS.push(r); saveRecs(); recPut(r); M.recd = true; renderGame(); toast('対戦記録に残しました');
}
/* キーボードでも、場・山などを押せるように */
$('#game').addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const t = e.target.closest('[role=button]:is([data-zi],[data-l],[data-call])'); if (t) { e.preventDefault(); t.click(); } });
/* ドラッグで出す・攻撃する・動かす。つかむ物 PL.grab・動かせる手 PL.drag・ライン以外に置く時 PL.drop は、各ゲームの play.js */
$('#game').addEventListener('pointerdown', e => {
  dragged = false; if (!M.req || M.curtain) return; const [h, u] = PL.grab(e, M.req.r) || []; if (!h) return;
  const x = e.clientX, y = e.clientY; let gh = null;
  const mv = e => {
    if (!gh) { if (Math.hypot(e.clientX - x, e.clientY - y) < 12 || !M.req || M.board || !M.req.r.opts.some(o => PL.drag(o, M.req.r) && okey(o) === u)) return; M.sel = u; gh = h.cloneNode(true); gh.id = 'ghost'; renderGame(); document.body.append(gh); }
    gh.style.left = e.clientX + 'px'; gh.style.top = e.clientY + 'px'; e.preventDefault();
  };
  const up = e => {
    removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); if (!gh) return; gh.remove(); dragged = true; setTimeout(() => (dragged = false), 50);
    const at = e.type === 'pointerup' && document.elementFromPoint(e.clientX, e.clientY); if (!at || PL.drop?.(at)) return;
    const l = at.closest('[data-l].go'); if (l) tapLine(...l.dataset.l.split(',').map(Number));
  };
  addEventListener('pointermove', mv, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});
