/* デッキを組むカードゲームの共通部分 — d-play.js：対戦の準備・決着・メニュー */
function renderSetup() {
  const L = sortedDecks(), any = DECKS.length > 1, opts = (any ? `<option value="${RANDOM}">ランダム</option>` : '') + L.map(d => `<option value="${esc(d.id)}">${esc(d.name)}${deckCheck(d).errs.length ? '（未完成）' : ''}</option>`).join('');
  const last = store.get('lastDecks', []), m = modeNow(), X = MODES[m];
  [0, 1].forEach(k => {
    const e = $('#sd' + k), v = e.value || last[k]; e.innerHTML = opts; e.value = L.some(d => d.id === v) || (v === RANDOM && any) ? v : any ? RANDOM : L[0]?.id || '';
    $(`#sd${k}l`).textContent = X.label[k];
    drawName(k);
  });
  $('#fsw').hidden = m === 'online'; SPD.draw();
  $('#sfst').innerHTML = `<option value="">ランダム</option><option value="0">${X.names[0]}</option><option value="1">${X.names[1]}</option>`; $('#sfst').value = OPT.fst;
  drawResume();
  onlineSetup();
}
for (const [id, k] of [['#sfst', 'fst']]) $(id).addEventListener('change', e => { OPT[k] = e.target.value; store.set('opt', OPT); });
function pickDeck(v) {
  if (v !== RANDOM) return DECKS.find(d => d.id === v) || null;
  const pool = DECKS.filter(d => !deckCheck(d).errs.length); return pool.length ? pool[(Math.random() * pool.length) | 0] : null;
}
const newGid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8), pickFirst = f => (f === '' ? (Math.random() < 0.5 ? 0 : 1) : +f);
function makeCfg(mode, d0, d1, names, first, gt) {
  const ids = [...new Set([...Object.keys(d0.cards), ...Object.keys(d1.cards)])];
  return { v: 5, gid: newGid(), mode, lv: lvOf(mode, gt), seed: newSeed(), first: pickFirst(first), decks: [{ ...d0.cards }, { ...d1.cards }], did: [d0.id, d1.id], dn: [d0.name, d1.name], names, cards: ids.map(i => cardLine(card(i))) };
}
function startFrom(sel, mode, nm, gt) { // gt … 勝ち抜きバトルの状態（16j-gaunt.js）。 うまくいかない理由（文）を返す
  const d = sel.map(pickDeck);
  if (!d[0] || !d[1]) return sel.includes(RANDOM) ? 'ランダムで選べる、50枚そろったデッキがありません' : 'デッキを選んでください';
  for (const x of d) { const k = deckCheck(x); if (k.errs.length) return `「${x.name}」は構築条件を満たしていません：${k.errs.join('、')}`; }
  startGame({ ...makeCfg(mode, d[0], d[1], [0, 1].map(k => nm[k] || (k === 0 && mode === 'cpu' ? myName0() : MODES[mode].names[k])), OPT.fst, gt), ...(gt ? { gt } : {}), from: { sel, nm } }); playStart(mode);
  if (sel[0] === RANDOM && mode === 'cpu') toast(`あなたのデッキ：${d[0].name}`);
  return '';
}
$('#sgo').addEventListener('click', () => {
  if (Online.active()) Online.leave(); if (gtOn()) return gtGo();
  const nm = [0, 1].map(k => $('#sn' + k).value.replace(/[<>"`]/g, '').trim()), sel = [$('#sd0').value, $('#sd1').value]; store.set('vbsim.pnames', nm); store.set('lastDecks', sel); if (modeNow() === 'cpu') nm[1] = ''; // CPUには名前を付けない（16t-cpulv.js）
  const e = startFrom(sel, modeNow(), nm); $('#serr').textContent = e; if (!e) show('game');
});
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
/* プレイ履歴（16g-playhist.js）に出す値 */
const playInfo = () => M.G && { names: M.G.names, decks: G.online ? [0, 1].map(k => (k === G.online.me ? Online.deckName() : '')) : M.cfg.dn, score: M.G.P.map(PL.score), round: M.G.round ? `${M.G.round}${PL.turn}` : '', first: M.first0, why: M.G.reason };
/* カードの詳細に出す形。いまのマスタにないカード（試合を始めたあとに消えた・トークン）は、試合が持っている情報から作る */
const gameCard = id => { const e = M.G?.db[id]; return card(id) || (e && e.id === id ? { ...e, no: noOf(id), name: e.n, rar: '', set: [], grade: '', aff: '', sum: true, text: descFx(e).map(x => '・' + x).join('\n'), ...PL.gc(e) } : null); };
/* エリアの一覧。L：[[カード, 下に出す文（なければ出さない）], …] を置いた順で渡す（並べるのは c-play.js の zoneList）。put：置いた順の呼び方 */
const zoneBox = (title, L, put = '置いた順') => { const d = x => M.G.d(x[0]); zoneList(title, L, put, { d, by: (a, b) => cardOrd(d(a), d(b)), cell: ([c, t]) => `<div>${cardH(M.G.d(c), { attr: `data-gi="${esc(c.id)}"` })}${t == null ? '' : `<span class="mute fs13">${t}</span>`}</div>`, again: () => zoneBox(title, L, put) }); };
const infoDlg = id => { const c = gameCard(id); if (c) cardDlg(c); };
Object.assign(GACT, {
  zinfo: b => zoneDlg(b.dataset.z),
  mok() { const r = M.req?.r, o = r && r.opts.find(o => okey(o) === M.ms[0]); if (!o || !msOk(r)) return; M.plan = Object.assign(M.ms.slice(1), { act: r.act }); answer(o); }, // まとめて選んだ時
  again() { if (G.tut) return Tutor.start(); if (G.gt) return gtNext(); const f = M.cfg.from, m = M.cfg.mode; if (!f || startFrom(f.sel, m, f.nm)) { startGame({ ...M.cfg, gid: newGid(), seed: newSeed(), first: pickFirst(OPT.fst) }); playStart(m); } renderGame(); },
});
Fx.set({ sp: () => (NOFX.on() ? 0 : +OPT.sp) });
const FX_ONLY = ['result', 'place', 'hit', 'down', 'destroy', 'eff', 'glow']; // 帯（cutBand）を出さず、演出だけのもの
const lineEl = (p, l) => $(`#game [data-l="${p},${l}"]`), FXP = ['#39a0ff', '#ffc531']; // 演出（16k-fx.js）に渡す、ラインの場所と、2人の色
/* 大きな知らせ（カットイン）の外わく。演出速度に合わせる（演出なしなら出さない）。draw … 中身の HTML を返す */
function cutBand(k, draw, cls = '') {
  document.querySelector('.cutin')?.remove();
  const ms = CUT_MS[k] * +OPT.sp, X = M.G; if (NOFX.on() || !ms || !X || view !== 'game') return;
  const e = document.createElement('div'); e.className = `cutin ${k}${cls}${isDuo() && OPT.face && viewer() === 1 ? ' flip' : ''}`; e.style.setProperty('--ms', ms + 'ms'); e.setAttribute('role', 'status');
  e.innerHTML = draw(X); document.body.appendChild(e); setTimeout(() => e.remove(), ms + 60); return e;
}
/* カードを出した時の演出。big … このレベル（コスト）から上は、絵を大きく映す（テンポのため、同じカードは1試合に1回だけ） */
const BIGS = { g: null, s: new Set() };
const firstBig = id => { const g = M.cfg?.gid || 'on'; if (BIGS.g !== g) Object.assign(BIGS, { g, s: new Set() }); return !BIGS.s.has(id) && !!BIGS.s.add(id); };
const showCard = (c, col, label) => Fx.show({ img: IMG[c.id], name: c.n, label, c: col, flip: isDuo() && OPT.face && viewer() === 1 }); // カードの絵を大きく映す
const placeFx = (d, c, col, big, label) => (c.cost >= big && firstBig(c.id) ? showCard(c, col, label) : Fx.land(lineEl(d.p, d.l), col));
let dragged = false;

/* ========== 対戦画面（ホロビート・にじななで同じ部分。ゲームごとの値は play.js の PL） ========== */
function startGame(cfg, log = []) {
  const id = ++M.id, db = Object.fromEntries(cfg.cards.map(parseCardLine).map(c => [c.id, c])), rep = log.slice(); let quiet = rep.length > 0; // quiet … 入れ直した手のあと、次に選ぶ場面までは、演出をくり返さない
  Object.assign(M, { cfg, log: [], req: null, sel: null, holder: cfg.first, curtain: false, peek: false, hide: false, hideWin: false, recd: false, first0: cfg.first });
  G = { mode: cfg.mode, tut: !!cfg.tut, gt: cfg.gt || null, over: null, online: cfg.mode === 'online' ? { role: 'host', me: 0, ended: '' } : null };
  const live = () => id === M.id, never = new Promise(() => {});
  const io = {
    async ask(r) {
      if (!live()) return never;
      if (rep.length) { const x = rep.shift(); if (cfg.mode === 'cpu' && typeof snapTake === 'function') { snapTake(M.G, r); snapPut(M.G, x[0]); } M.log.push(x); M.holder = r.p; return x[0]; }
      if (cfg.mode === 'cpu' && typeof snapTake === 'function') snapTake(M.G, r); // CPUの先読みで、ここから試すための写し（c-tree.js）
      quiet = false; let i; const cpu = cfg.mode === 'cpu' && r.p === 1;
      if (cpu) { renderGame(); const ms = PL.slow.includes(r.act) ? 450 : PL.fast; if (cfg.tut) { await wait(ms); if (!live()) return never; i = await Tutor.cpu(r); } else i = await cpuAnswer(cfg, r, ms, live); }
      else if (cfg.tut) i = await Tutor.ask(r);
      else if (G.online && r.p === 1) i = await Online.askRemote(r);
      else i = await new Promise(res => { M.req = { r, res }; M.sel = null; M.board = false; M.curtain = cfg.mode === 'duo' && M.holder !== r.p; keepGame(); Online.asked(); renderGame(); });
      if (!live()) return never;
      if (cfg.mode === 'cpu' && typeof snapPut === 'function') snapPut(M.G, i);
      M.req = null; M.sel = null; M.log.push([i, cpu ? 0 : PL.more?.(r) ? 2 : 1, ...(G.online ? [r.p, M.G.turn] : [])]); keepGame(); return i;
    },
    async ev(k, d) {
      if (!live()) return never; if (rep.length) return;
      if (k === 'over') return finish();
      if (quiet) return;
      renderGame(); let t = 0; if (CUT_MS[k]) { t = cutin(k, d); Online.sendCut(k, d); } // t … 演出の長さ（ミリ秒）。決まっていなければ CUT_MS
      if (k === 'note') { toast(d.m); Online.sendCut(k, d); }
      await FXSKIP.wait(t > 0 ? t : ((NOFX.on() && !G.online ? 0 : CUT_MS[k]) || PL.ev[k] || (CUT_MS[k] ? 250 : 60)) * +OPT.sp); // 表示しない時も、盤面が変わったことがわかる間はあける（オンラインは相手に合わせる）
      if (!live()) return never;
    },
  };
  M.G = new Game(cfg, db, io); if (cfg.tut) Tutor.prep(M.G);
  M.G.play().catch(e => { console.error(e); ERRLOG.push(String(e?.message || e)); if (!live()) return; if (!cfg.tut) store.set('game', null); M.id++; M.G = G = null; show('play'); toast('試合を続けられませんでした。もう一度始めてください'); });
}
/* 決着・対戦終了の大きな表示 */
function winH() {
  if (M.hideWin) return '';
  if (G.online?.ended) return endedH();
  if (!G.over) return '';
  const X = M.G, w = G.over.winner, msg = `<span class="wt">試合終了</span><b>${esc(X.names[w])}の勝利！</b><span class="ws">${esc(X.reason)}・${X.round}${PL.turn}</span>${gtMsg()}`;
  return `<div class="winov" role="dialog" aria-label="${esc(X.names[w])}の勝利"><div class="wincard">${isDuo() && OPT.face ? `<div class="wflip">${msg}</div>` : ''}${msg}<div class="btns">${againH()}<button data-g="exit"${exitCls()}>${exitN()}</button><button data-g="seeboard">盤面を見る</button>${G.mode === 'hot' || G.tut ? '' : `<button data-g="rec"${M.recd ? ' disabled' : ''}>${M.recd ? '記録しました' : '対戦記録に残す'}</button>`}${canUndo() ? '<button data-g="undo" class="undo">↶ 一手戻る</button>' : ''}</div></div></div>`;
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
/* カードを選ぶ大きな画面の中身。can：選べるもの／so：いま選んでいるもの／on：選んだ印をつけるか／hint：まだ選んでいない時の言葉
   ほかは、ゲームごとに足す所（badge：カードの角の印・name：カードの下の文・ord：並べかえない・ok：いちばん左の決定ボタン・rest：カードのほかの選択肢も出すか） */
function pickBox(r, can, { so = selOpts()[0], on = o => okey(o) === M.sel, hint = 'カードをタップして選んでください', badge = () => '', name = null, ord = false, ok = '', rest = true } = {}) {
  const X = M.G, sd = so?.c && X.d(so.c), show = r.show || [], ix = o => r.opts.indexOf(o);
  const it = (c, o) => `<div>${cardH(X.d(c), { cls: o ? (on(o) ? 'sel' : '') : can.length ? 'no' : '', attr: o ? `data-pk="${okey(o)}"` : `data-gi="${esc(c.id)}"` })}${badge(o)}<span>${esc(name ? name(c, o) : X.d(c).n)}</span></div>`;
  const L = [...show.map(c => it(c, can.find(o => o.c === c))), ...can.filter(o => !show.includes(o.c)).sort((a, b) => (ord ? 0 : cardOrd(X.d(a.c), X.d(b.c)))).map(o => it(o.c, o))];
  return `${pkOpen(r, 'カードを選ぶ')}<h3>${whoQ(r)}${esc(r.text)}</h3>
<div class="pkgrid">${L.join('')}</div>
<div class="pktx">${sd ? `<b>${esc(sd.n)}</b>　${esc((gameCard(sd.id)?.text || '効果なし').replace(/\n/g, '　'))}` : can.length ? `<span class="mute">${hint}</span>` : ''}</div>
<div class="btns">${ok || (can.length ? `<button class="hot" ${so ? `data-o="${ix(so)}"` : 'disabled'}>これにする</button><button ${sd ? `data-gi="${esc(sd.id)}"` : 'disabled'}>ⓘ 詳細</button>` : '')}${r.opts.filter(o => rest && !can.includes(o)).map(o => `<button data-o="${ix(o)}"${can.length ? '' : ' class="hot"'}>${esc(o.label)}</button>`).join('')}<button data-g="board">盤面を確認</button></div></div></div>`;
}
/* まとめて選ぶ場面（置く順番。ホロビートは、使うエナも）。エンジンは1枚ずつ聞くので、まとめて選んだ残り（M.plan）は続けて自動で答える
   置く順番の場面の印は、r.ord（何枚目か）か r.act = 'order' */
const isOrd = r => !!r?.ord || r?.act === 'order', multiR = r => (r?.act === 'pay' || isOrd(r) ? r : null);
const msOn = k => !!multiR(M.req?.r) && M.msr === M.req.r && M.ms.includes(k);
const msCol = (r, L) => !r.need || L.some(k => M.G.d(r.opts.find(o => okey(o) === k).c).c === r.need); // 必要な色が入っているか
const msLeft = r => Math.max(0, r.opts.filter(o => o.k === 'card').length - 1 - M.ms.length); // 順番：あと何枚か（最後の1枚は決まる）
const msOk = r => (r.act === 'pay' ? M.ms.length === r.n && msCol(r, M.ms) : !msLeft(r));
function msInit(r) { // はじめは、エナなら自動の払い方を選んだ状態にしておく
  if (M.msr === r) return; const X = M.G; M.msr = r; M.msl = '';
  M.ms = r.act === 'pay' ? X.autoPay(r.p, r.n, r.need, !r.need).map(e => 'e' + X.P[r.p].ena.indexOf(e)) : [];
}
function msTap(r, k) {
  const at = M.ms.indexOf(k); M.msl = k;
  if (at >= 0) M.ms.splice(at, 1);
  else { if (r.act === 'pay' && M.ms.length >= r.n) { const j = M.ms.findIndex((_, j) => msCol(r, [...M.ms.filter((_, i) => i !== j), k])); M.ms.splice(Math.max(0, j), 1); } M.ms.push(k); } // 枚数がいっぱいなら、先に選んだものと入れかえる
  renderGame();
}
/* まとめて選んだ残りを答える。答えたら true */
function planNext() {
  const r = M.req?.r, o = M.plan?.length && multiR(r) && r.act === M.plan.act && r.opts.find(o => okey(o) === M.plan[0]); if (!o) { if (r) M.plan = null; return false; }
  M.plan.shift(); answer(o); return true;
}
/* 順番を決める画面：タップした順に番号がつき、1回で決める */
function orderBox(r, can) {
  msInit(r); const n = msLeft(r), at = o => M.ms.indexOf(okey(o)) + 1 || (n ? 0 : can.length); // 残った1枚は、いちばん下の番号
  return pickBox(r, can, {
    ord: true, so: can.find(o => okey(o) === M.msl) || null, on: o => msOn(okey(o)), badge: o => (at(o) ? `<i class="ordn">${at(o)}</i>` : ''), rest: !M.ms.length,
    hint: 'タップした順に番号がつきます。1が一番上、残った1枚が一番下です', ok: `<button class="hot" data-g="mok"${n ? ' disabled' : ''}>${n ? `あと${n}枚選ぶ` : 'この順番で置く'}</button>`,
  });
}
/* カードを並べて見せる（重なっているカードなど。タップで詳細） */
const cardsH = L => `<div class="zgrid">${L.map(c => `<div>${cardH(M.G.d(c), { attr: `data-gi="${esc(c.id)}"` })}</div>`).join('')}</div>`;
const pkOpen = (r, label, cls) => `<div class="winov pkov" role="dialog" aria-label="${label}"${isDuo() && OPT.face && r.p === 1 ? ' style="rotate:180deg"' : ''}><div class="pkcard${cls ? ' ' + cls : ''}">${clockHTML()}`;
/* 操作欄のうち、全ゲームで同じもの：対戦終了・決着・相手を待つ間・盤面を見ている間。ふつうの操作の時は空（続きは各ゲームの actH） */
function actTop(r) {
  const X = M.G;
  if (G.online?.ended) return `<div class="q">${esc(G.online.ended)}</div><div class="btns"><button class="hot" data-g="exit">ホームへ戻る</button></div>`;
  if (G.over) return `<div class="q">${esc(X.names[G.over.winner])}の勝ち（${esc(X.reason)}）</div><div class="btns"><button class="hot" data-g="seewin">結果を見る</button><button data-g="exit">ホームへ戻る</button></div>`;
  if (!r || M.curtain) return `${recentH()}<div class="q opq"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>${G.online && Online.waitingPeer() ? `${esc(X.names[1 - G.online.me])} が考えています` : X.round ? `${PL.turn}${X.round}・${esc(X.phase)}` : 'じゅんび中'}</div>`;
  const big = bigPick(); return big || M.board ? `${big ? recentH() : ''}<div class="q">${esc(r.text)}</div><div class="btns"><button class="hot" data-g="pick">選択に戻る</button></div>` : '';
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
  if (!X || !G) { root.innerHTML = NOGAME; return; }
  if (planNext()) return;
  if (!G.tut) playTick(); if (G.online?.role === 'host') Online.queueState();
  const me = viewer(), op = 1 - me, shut = isDuo() && M.curtain, r = M.req?.r;
  const opn = G.over || (G.mode === 'cpu' && M.peek) || (G.mode === 'hot' && !M.hide);
  const pk = pickH(), pg = root.querySelector('.pkgrid,.splist'), py = pg?.scrollTop || 0;
  if (pk && !pg && $('.toast')) $('.toast').hidden = true; // 見出しに重ねない
  root.innerHTML = `<div class="tb ${isDuo() && OPT.face && me === 1 ? 'face' : ''}">${sbH(op, me)}<div class="ophand"><b>${esc(X.names[op])}の手札 ${X.P[op].hand.length}</b><div>${X.P[op].hand.slice().sort((a, b) => (opn ? cardOrd(X.d(a), X.d(b)) : 0)).map(c => (opn && c.id !== '?' ? `<button data-gi="${esc(c.id)}">${esc(X.d(c).n)}</button>` : '<i></i>')).join('')}</div></div>
${boardH(op, true)}<div class="mid5">${PL.mid(X)}</div>${boardH(me, false)}
<div class="hh" aria-label="${esc(X.names[me])}の手札">${handH(me, !shut)}</div><div class="actbar ${r?.act === 'main' && !shut ? 'mainp' : ''}" aria-live="polite">${pk ? '' : clockHTML()}${actH()}</div>
<aside class="side"><b>ログ</b><div class="hlog">${logH(120)}</div></aside></div>${pk}${winH()}${switchH()}`;
  if (pk) root.querySelector('.pkgrid,.splist').scrollTop = py;
  fitHand(); scrollFix(root); if (r && !shut && !pk && !M.board) addFold(root); placePk(root); markHand(root); const sd = root.querySelector('.side'); if (sd) sd.scrollTop = sd.scrollHeight; X.fresh = null; logFill(); if (G.tut) Coach.draw();
  Fx.ending(!!G.over, () => ({ name: X.names[G.over.winner], me: G.online || G.mode === 'cpu' ? G.over.winner === me : null }));
}
/* 決着のあと、対戦記録に残す（自分＝下側から見た結果） */
function recThis() {
  if (M.recd || !G.over) return;
  const X = M.G, me = G.online ? viewer() : 0, on = !!G.online, c = M.cfg;
  keepRec({ deckId: on ? Online.deckId() : c.did[0], deckName: on ? Online.deckName() : c.dn[0], opp: on ? 'オンラインの相手' : c.dn[1], first: M.first0 === me, win: G.over.winner === me, name: X.names[1 - me], memo: `${CFG.name}・${X.round}${PL.turn}`, env: String(store.get('vbsim.lastEnv', '') || '') });
}
/* 盤面のタップ。ゲームごとの動きは PL：now（手札を押したらすぐ決まる場面）・tap（ほかの物。済んだら true）・tapPk（選ぶ画面のカード）・tapZone（場所） */
$('#game').addEventListener('click', e => {
  if (dragged) { dragged = false; return; } if (!M.G) return;
  const q = s => e.target.closest(s), g = q('[data-g]'), h = q('[data-h]'), pk = q('[data-pk]'), gi = q('[data-gi]'), o = q('[data-o]'), l = q('[data-l]'), zi = q('[data-zi]');
  if (g) return GACT[g.dataset.g]?.(g);
  if (o && M.req) return answer(M.req.r.opts[+o.dataset.o]);
  if (PL.tap?.(q)) return;
  if (h || pk) {
    if (h && M.req && !M.curtain && PL.now?.includes(M.req.r.act)) { const x = M.req.r.opts.find(o => o.u === +h.dataset.h); return x ? answer(x) : undefined; }
    if (!M.req || (h && isDuo() && M.curtain)) { const c = h && M.G.P.flatMap(P => P.hand).find(c => c.u === +h.dataset.h); return c && infoDlg(c.id); }
    const k = h ? 'h' + h.dataset.h : pk.dataset.pk; if (!h && multiR(M.req.r)) return msTap(M.req.r, k); M.sel = M.sel === k ? null : k; return renderGame();
  }
  if (gi) return infoDlg(gi.dataset.gi);
  if (l) return tapLine(...l.dataset.l.split(',').map(Number));
  if (PL.tapZone?.(zi, q)) return;
  if (zi) zoneDlg(zi.dataset.zi);
});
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
