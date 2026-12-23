/* ほろるーむ — play.js：対戦の準備と対戦画面
 * 試合の状態は「種（seed）＋選んだ答えの並び」で持つ（engine.js）。一手戻す・途中から再開・プレイ学習は、これを入れ直して再現する
 *   M … この端末で動いている試合。G … 共用ファイル（ログなど）が見る形（base.js）
 * オンライン対戦の子は、親から届いた盤面を表示するだけ（online.js） */
/* プレイ履歴（16g-playhist.js）に出す値 */
const PLH_UNIT = { name: '残りハート', label: '残りハートの枚数' };
const playInfo = () => M.G && { lv: M.cfg && G.mode === 'cpu' ? (M.cfg.lv === '0' ? 'よわい' : 'ふつう') : '', names: M.G.names, decks: G.online ? [0, 1].map(k => (k === G.online.me ? Online.deckName() : '')) : M.cfg.dn, score: M.G.P.map(p => p.hearts.length), round: M.G.round ? `${M.G.round}ラウンド` : '', first: M.first0, why: M.G.reason };
function startGame(cfg, log = []) {
  const id = ++M.id, db = Object.fromEntries(cfg.cards.map(parseCardLine).map(c => [c.id, c])), rep = log.slice();
  Object.assign(M, { cfg, log: [], req: null, sel: null, holder: cfg.first, curtain: false, peek: false, hide: false, hideWin: false, recd: false, first0: cfg.first });
  G = { mode: cfg.mode, over: null, online: cfg.mode === 'online' ? { role: 'host', me: 0, ended: '' } : null };
  const live = () => id === M.id, never = new Promise(() => {});
  const io = {
    async ask(r) {
      if (!live()) return never;
      if (rep.length) { const x = rep.shift(); M.log.push(x); M.holder = r.p; return x[0]; }
      let i; const cpu = cfg.mode === 'cpu' && r.p === 1;
      if (cpu) { renderGame(); await wait(r.act === 'main' || r.act === 'battle' ? 450 : 200); if (!live()) return never; i = Cpu.pick(M.G, r, +cfg.lv); }
      else if (G.online && r.p === 1) i = await Online.askRemote(r);
      else i = await new Promise(res => { M.req = { r, res }; M.sel = null; M.board = false; M.curtain = cfg.mode === 'duo' && M.holder !== r.p; keepGame(); Online.asked(); renderGame(); });
      if (!live()) return never;
      M.req = null; M.sel = null; M.log.push([i, cpu ? 0 : multiR(r) ? 2 : 1]); keepGame(); return i;
    },
    async ev(k, d) {
      if (!live()) return never; if (rep.length) return;
      if (k === 'over') return finish();
      renderGame(); if (CUT_MS[k]) { cutin(k, d); Online.sendCut(k, d); }
      if (k === 'note') { toast(d.m); Online.sendCut(k, d); }
      await wait(CUT_MS[k] || { result: 900, note: 450, place: 350, waza: 550, hit: 550, down: 250, destroy: 350, turn: 250 }[k] || 60);
      if (!live()) return never;
    },
  };
  M.G = new Game(cfg, db, io);
  M.G.play().catch(e => { console.error(e); ERRLOG.push(String(e?.message || e)); if (!live()) return; store.set('game', null); M.id++; M.G = G = null; show('play'); toast('試合を続けられませんでした。もう一度始めてください'); });
}
/* まとめて選ぶ場面（使うエナ・山札の下に置く順番）。エンジンは1枚ずつ聞くので、まとめて選んだ残り（M.plan）は続けて自動で答える */
const multiR = r => (['pay', 'order'].includes(r?.act) ? r : null);
const msOn = k => !!multiR(M.req?.r) && M.msr === M.req.r && M.ms.includes(k);
const msCol = (r, L) => !r.need || L.some(k => M.G.d(r.opts.find(o => okey(o) === k).c).c === r.need); // 必要な色が入っているか
const msOk = r => (r.act === 'pay' ? M.ms.length === r.n && msCol(r, M.ms) : M.ms.length >= r.opts.length - 1);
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
const okey = o => (o.k === 'ena' ? 'e' + o.i : o.u ? 'h' + o.u : o.c ? 'c' + o.c.u : '');
function handH(p, open) {
  const X = M.G, r = M.curtain ? null : M.req?.r, can = new Set(r && r.p === p ? r.opts.filter(o => o.u && ['hand', 'sk', 'play'].includes(o.k)).map(o => o.u) : []);
  if (!open) return X.P[p].hand.map(() => '<div class="hbk"></div>').join('');
  return X.P[p].hand.slice().sort((a, b) => cardOrd(X.d(a), X.d(b))).map(c => cardH(X.d(c), { cls: `${M.sel === 'h' + c.u ? 'sel' : ''} ${can.size && !can.has(c.u) ? 'no' : ''}`, attr: `data-h="${c.u}"` })).join('');
}
/* 山札・墓地・エナなどからカードを選ぶ場面は、盤面の上に大きく出す（トリガーは、出せる場所が2つ以上ある時だけ） */
const spotOpts = r => (r?.act === 'trigger' ? r.opts.filter(o => o.k === 'play') : []); // トリガーで出せる場所
const bigPick = () => { const r = M.curtain || G.over || G.online?.ended ? null : M.req?.r; return r && (r.act === 'trigger' ? spotOpts(r).length > 1 : (r.show || []).length || r.opts.some(o => o.k === 'ena' || o.k === 'card')) ? r : null; };
/* トリガーで出す場所を選ぶ画面。どのラインも同じ見た目で並べる（1つだけ目立たせない） */
function spotH(r) {
  const X = M.G, c = r.show?.[0], w = o => { const c = X.top(r.p, o.l); return /ダブルオーバービート/.test(o.label) ? o.label.replace(/^.*?(第\d・\d)ラインを重ねて.*$/, '$1ラインを重ねる（ダブル）') : c ? X.d(c).n : '空いているラインに新しく出す'; };
  const im = o => { // いまそのラインにいるカード（ダブルは2枚、空きは枠だけ）
    const m = /第(\d)・(\d)ラインを重ねて/.exec(o.label), L = (m ? [m[1] - 1, m[2] - 1] : [o.l]).map(l => X.top(r.p, l)).filter(Boolean);
    return `<i class="spim">${L.map(c => cardH(X.d(c), { tag: 'div' })).join('') || '<em></em>'}</i>`;
  };
  return `<div class="winov pkov" role="dialog" aria-label="出す場所を選ぶ"${isDuo() && OPT.face && r.p === 1 ? ' style="rotate:180deg"' : ''}><div class="pkcard spcard">${clockHTML()}<div class="sphd">${c ? cardH(X.d(c), { attr: `data-gi="${esc(c.id)}"` }) : ''}<h3>${G.mode === 'cpu' || G.online ? '' : esc(X.names[r.p]) + '：'}${esc(r.text)}<br>どこに出しますか？</h3></div>
<div class="splist">${spotOpts(r).sort((a, b) => /ダブル/.test(a.label) - /ダブル/.test(b.label) || a.l - b.l).map(o => `<button data-o="${r.opts.indexOf(o)}">${im(o)}<b>第${o.l + 1}ライン</b><span>${esc(w(o))}</span></button>`).join('')}</div>
<div class="btns">${r.opts.filter(o => o.k !== 'play').map(o => `<button data-o="${r.opts.indexOf(o)}">${esc(o.label)}</button>`).join('')}<button data-g="board">盤面を確認</button></div></div></div>`;
}
function pickH() {
  const r = bigPick(); if (!r || M.board) return ''; if (r.act === 'trigger') return spotH(r);
  const X = M.G, mu = multiR(r), ord = r.act === 'order'; if (mu) msInit(r);
  const can = r.opts.filter(o => o.k === 'ena' || o.k === 'card'), so = mu ? can.find(o => okey(o) === M.msl) : selOpts()[0], sd = so?.c && X.d(so.c), show = r.show || [];
  const it = (c, o) => `<div>${cardH(X.d(c), { cls: o ? ((mu ? msOn(okey(o)) : okey(o) === M.sel) ? 'sel' : '') : can.length ? 'no' : '', attr: o ? `data-pk="${okey(o)}"` : `data-gi="${esc(c.id)}"` })}${ord && msOn(okey(o)) ? `<i class="ordn">${M.ms.indexOf(okey(o)) + 1}</i>` : ''}<span>${esc(o?.k === 'ena' && !mu ? (o.e ? (o.e.used ? '使用済み' : '未使用') : (/（(使用済み|未使用)）$/.exec(o.label) || [])[1] || '') : X.d(c).n)}</span></div>`;
  const L = [...show.map(c => it(c, can.find(o => o.c === c))), ...can.filter(o => !show.includes(o.c)).sort((a, b) => (ord ? 0 : cardOrd(X.d(a.c), X.d(b.c)))).map(o => it(o.c, o))];
  const hint = !mu ? 'カードをタップして選んでください' : ord ? 'タップした順に番号がつきます。1が一番上、残った1枚が一番下です' : `${M.ms.length}/${r.n}枚${msCol(r, M.ms) ? '。タップで入れかえられます' : `。${COLN[r.need]}のエナが1枚は必要です`}`;
  return `<div class="winov pkov" role="dialog" aria-label="カードを選ぶ"${isDuo() && OPT.face && r.p === 1 ? ' style="rotate:180deg"' : ''}><div class="pkcard">${clockHTML()}<h3>${G.mode === 'cpu' || G.online ? '' : esc(X.names[r.p]) + '：'}${esc(r.text)}</h3>
<div class="pkgrid">${L.join('')}</div>
<div class="pktx">${sd ? `<b>${esc(sd.n)}</b>　${esc((gameCard(sd.id)?.text || '効果なし').replace(/\n/g, '　'))}` : can.length ? `<span class="mute">${hint}</span>` : ''}</div>
<div class="btns">${mu ? `<button class="hot" data-g="mok"${msOk(r) ? '' : ' disabled'}>${ord ? (msOk(r) ? 'この順番で置く' : `あと${r.opts.length - 1 - M.ms.length}枚選ぶ`) : M.ms.length < r.n ? `あと${r.n - M.ms.length}枚選ぶ` : msOk(r) ? `エナ${r.n}枚を使う` : `${COLN[r.need]}が1枚必要`}</button>${!ord && canUndo() ? '<button data-g="undo">やめる</button>' : ''}` : can.length ? `<button class="hot" ${so ? `data-o="${r.opts.indexOf(so)}"` : 'disabled'}>これにする</button><button ${sd ? `data-gi="${esc(sd.id)}"` : 'disabled'}>ⓘ 詳細</button>` : ''}${r.opts.filter(o => !can.includes(o)).map(o => `<button data-o="${r.opts.indexOf(o)}"${can.length ? '' : ' class="hot"'}>${esc(o.label)}</button>`).join('')}<button data-g="board">盤面を確認</button></div></div></div>`;
}
/* 操作の欄 */
function actH() {
  const X = M.G, r = M.req?.r;
  if (G.online?.ended) return `<div class="q">${esc(G.online.ended)}</div><div class="btns"><button class="hot" data-g="exit">ホームへ戻る</button></div>`;
  if (G.over) return `<div class="q">${esc(X.names[G.over.winner])}の勝ち（${esc(X.reason)}）</div><div class="btns"><button class="hot" data-g="seewin">結果を見る</button><button data-g="exit">ホームへ戻る</button></div>`;
  if (!r || M.curtain) return `${recentH()}<div class="q opq"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>${G.online && Online.waitingPeer() ? `${esc(X.names[1 - G.online.me])} が考えています` : X.round ? `ラウンド${X.round}・${esc(X.phase)}` : 'じゅんび中'}</div>`;
  if (bigPick()) return `${recentH()}<div class="q">${esc(r.text)}</div><div class="btns"><button class="hot" data-g="pick">選択に戻る</button></div>`;
  const so = selOpts(), btn = r.opts.filter(o => ['no', 'yes', 'bot', 're', 'draw', 'last'].includes(o.k) || (o.k === 'play' && r.act === 'trigger')), pick = r.opts.filter(o => o.k === 'ena' || o.k === 'card');
  const sc = M.sel && (r.opts.find(o => okey(o) === M.sel)?.c || X.P[r.p].hand.find(c => 'h' + c.u === M.sel)), sd = sc && X.d(sc);
  const tip = { main: '光ったラインへスワイプ（タップでもOK）', charge: 'エナゾーンへスワイプ（1ラウンドに1枚だけ）' }[r.act];
  const did = (o, i) => `<button data-o="${r.opts.indexOf(o)}" class="${['main', 'battle'].includes(r.act) && o.k === 'no' ? 'endm' : i === 0 && o.k !== 'no' ? 'hot' : ''}">${esc(o.k === 'sk' ? `${o.as === 'W' ? 'ワザを使う' : 'ブーストする'}（エナ${o.pay}・+${o.add}）` : ['hand', 'ena', 'card'].includes(o.k) ? 'これにする' : o.label.replace(/^第(\d)ラインの.+にオーバービート/, '第$1ラインにオーバービート'))}</button>`;
  const others = pick.filter(o => !(r.show || []).includes(o.c)).sort((a, b) => cardOrd(X.d(a.c), X.d(b.c)));
  return `${sd ? '' : recentH()}<div class="q">${G.mode === 'cpu' || G.online ? '' : esc(X.names[r.p]) + '：'}${esc(r.text)}</div>
${(r.show || []).length || pick.length ? `<div class="picks" style="--n:${(r.show || []).length + others.length}">${(r.show || []).map(c => { const o = pick.find(o => o.c === c); return cardH(X.d(c), { cls: o && okey(o) === M.sel ? 'sel' : '', attr: o ? `data-pk="${okey(o)}"` : `data-gi="${esc(c.id)}"` }); }).join('')}${others.map(o => cardH(X.d(o.c), { cls: okey(o) === M.sel ? 'sel' : '', attr: `data-pk="${okey(o)}" title="${esc(o.label)}"` })).join('')}</div>` : ''}
${sd ? `<div class="sdt"><b>${esc(sd.n)}</b>　${esc((gameCard(sd.id)?.text || '効果なし').replace(/\n/g, '　'))}</div>` : tip ? `<div class="sdt mute tip">${tip}</div>` : ''}
<div class="btns">${so.map(did).join('')}${sd ? `<button data-gi="${esc(sd.id)}">ⓘ 詳細</button>` : ''}${(so.length && r.act === 'main' ? [] : btn).map((o, i) => did(o, so.length ? 1 : i)).join('')}</div>`;
}
const sbH = (up, bot) => {
  const X = M.G, now = p => (X.turn === p && X.round && !G.over ? 'now' : ''), pn = p => `${X.round ? `<i class="fst">${X.first === p ? '先' : '後'}</i>` : ''}${esc(X.names[p])}`;
  return `<div class="sb"><button class="menu" data-g="menu" aria-label="メニュー">≡</button><div class="pn ${now(up)}">${pn(up)}</div><div class="mid"><b>${X.round ? `ラウンド${X.round}` : '準備'}</b>${G.over ? '試合終了' : X.bl >= 0 ? `第${X.bl + 1}ラインのバトル` : esc(X.phase)}</div><div class="pn r ${now(bot)}">${pn(bot)}</div><button class="lgb" data-g="log">ログ</button></div>`;
};
/* 決着・対戦終了の大きな表示 */
function winH() {
  if (M.hideWin) return '';
  if (G.online?.ended) return `<div class="winov" role="dialog" aria-label="対戦終了"><div class="wincard"><span class="wt">対戦終了</span><b>${esc(G.online.ended)}</b><div class="btns"><button class="hot" data-g="exit">ホームへ戻る</button><button data-g="seeboard">盤面を見る</button></div></div></div>`;
  if (!G.over) return '';
  const X = M.G, w = G.over.winner, msg = `<span class="wt">試合終了</span><b>${esc(X.names[w])}の勝利！</b><span class="ws">${esc(X.reason)}・${X.round}ラウンド</span>`;
  return `<div class="winov" role="dialog" aria-label="${esc(X.names[w])}の勝利"><div class="wincard">${isDuo() && OPT.face ? `<div class="wflip">${msg}</div>` : ''}${msg}<div class="btns">${G.online ? '' : '<button class="hot" data-g="again">もう一度</button>'}<button data-g="exit"${G.online ? ' class="hot"' : ''}>ホームへ戻る</button><button data-g="seeboard">盤面を見る</button>${G.mode === 'hot' ? '' : `<button data-g="rec"${M.recd ? ' disabled' : ''}>${M.recd ? '記録しました' : '対戦記録に残す'}</button>`}${canUndo() ? '<button data-g="undo" class="undo">↶ 一手戻る</button>' : ''}</div></div></div>`;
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
addEventListener('resize', () => { if (view === 'game' && M.G && !M.board && bigPick()) renderGame(); });
function renderGame() {
  if (view !== 'game') return;
  const root = $('#game'), X = M.G;
  if (!X || !G) { root.innerHTML = '<div class="wrap"><p>試合がありません。</p><button data-view="play">ホームへ戻る</button></div>'; return; }
  if (planNext()) return;
  playTick(); if (G.online?.role === 'host') Online.queueState();
  const me = viewer(), op = 1 - me, shut = isDuo() && M.curtain, r = M.req?.r;
  const opn = G.over || (G.mode === 'cpu' && M.peek) || (G.mode === 'hot' && !M.hide);
  const pk = pickH(), pg = root.querySelector('.pkgrid,.splist'), py = pg?.scrollTop || 0;
  if (pk && !pg && $('.toast')) $('.toast').hidden = true; // 見出しに重ねない
  root.innerHTML = `<div class="tb ${isDuo() && OPT.face && me === 1 ? 'face' : ''}">${sbH(op, me)}<div class="ophand"><b>${esc(X.names[op])}の手札 ${X.P[op].hand.length}</b><div>${X.P[op].hand.slice().sort((a, b) => (opn ? cardOrd(X.d(a), X.d(b)) : 0)).map(c => (opn && c.id !== '?' ? `<button data-gi="${esc(c.id)}">${esc(X.d(c).n)}</button>` : '<i></i>')).join('')}</div></div>
${boardH(op, true)}<div class="mid5">${LN.map(l => `<div class="${X.bl === l ? 'on' : ''}">${X.bl === l ? 'バトル' : `第${l + 1}ライン`}</div>`).join('')}</div>${boardH(me, false)}
<div class="hh" aria-label="${esc(X.names[me])}の手札">${handH(me, !shut)}</div><div class="actbar ${r?.act === 'main' && !shut ? 'mainp' : ''}" aria-live="polite">${pk ? '' : clockHTML()}${actH()}</div>
<aside class="side"><b>ログ</b><div class="hlog">${logH(120)}</div></aside></div>${pk}${winH()}${switchH()}`;
  if (pk) root.querySelector('.pkgrid,.splist').scrollTop = py;
  fitHand(); placePk(root); markHand(root); const sd = root.querySelector('.side'); if (sd) sd.scrollTop = sd.scrollHeight; X.fresh = null; logFill();
}
/* 決着のあと、対戦記録に残す（自分＝下側から見た結果） */
function recThis() {
  if (M.recd || !G.over) return;
  const X = M.G, me = G.online ? viewer() : 0, on = !!G.online, c = M.cfg;
  const r = { id: 'r' + Date.now() + Math.random().toString(36).slice(2, 6), t: Date.now(), date: today(), deckId: on ? Online.deckId() : c.did[0], deckName: on ? Online.deckName() : c.dn[0], opp: on ? 'オンラインの相手' : c.dn[1], first: M.first0 === me, win: G.over.winner === me, name: X.names[1 - me], memo: `ほろるーむ・${X.round}ラウンド`, env: String(store.get('vbsim.lastEnv', '') || '') };
  RECS.push(r); saveRecs(); recPut(r); M.recd = true; renderGame(); toast('対戦記録に残しました');
}
function zoneDlg(z) {
  const [p, k] = z.split(','), X = M.G, P = X.P[p], w = +k[1], by = (a, b) => cardOrd(X.d(a), X.d(b)), L = k[0] === 'w' ? P.zone[w].slice().sort((a, b) => by(a.c, b.c)).map(q => [q.c, `${q.as === 'W' ? 'ワザ' : 'ブースト'} +${X.zpow(+p, w, q)}`]) : k === 'ena' ? P.ena.slice().sort((a, b) => by(a.c, b.c)).map(e => [e.c, e.used ? '使用済み' : '未使用']) : P.grave.slice().sort(by).map(c => [c, '']);
  openDlg(`<h3>${esc(X.names[p])}の${k[0] === 'w' ? `第${w + 1}ラインのワザゾーン` : k === 'ena' ? 'エナ' : '墓地'}（${L.length}枚）</h3><div class="zgrid">${L.map(([c, t]) => `<div>${cardH(X.d(c), { attr: `data-gi="${esc(c.id)}"` })}<span class="mute fs13">${t}</span></div>`).join('') || 'まだありません。'}</div><button value="x" class="pri">閉じる</button>`);
}
const gameCard = id => { const e = M.G?.db[id]; return card(id) || (e && e.id === id ? { ...e, no: id, name: e.n, rar: '', set: [], grade: '', aff: raceN(e.r), sum: true, text: descFx(e).map(x => '・' + x).join('\n') } : null); };
function tapLine(p, l) {
  const r = M.req?.r, X = M.G;
  if (r && !M.curtain) {
    const o = r.opts.find(o => o.k === 'line' && o.p === p && o.l === l); if (o) return answer(o);
    const s = r.p === p ? selOpts().filter(o => o.k === 'play' && o.l === l) : []; if (s.length === 1) return answer(s[0]); if (s.length) return toast('出し方が2つあります。下のボタンから選んでください');
  }
  const st = X.P[p].line[l]; if (!st) return; const k = gameCard(X.top(p, l).id);
  openDlg(`${k ? cardInfo(k) : ''}<p class="m0">いまのパワー <b>${X.pw(p, l)}</b>・コスト <b>${X.cost(p, l)}</b>・${st.down ? 'ダウンしている' : 'ダウンしていない'}</p>${st.cs.length > 1 ? `<b>下に重なっているカード</b><div class="zgrid">${st.cs.slice(0, -1).reverse().map(c => `<div>${cardH(X.d(c), { attr: `data-gi="${esc(c.id)}"` })}</div>`).join('')}</div>` : ''}<button value="x" class="pri">閉じる</button>`);
}
/* 選んでいる手札をエナゾーンに置く（スワイプで離した時・選んでからエナゾーンをタップした時） */
function toEna(z) {
  const r = M.req?.r; if (!r || M.curtain || r.act !== 'charge' || z.dataset.zi !== r.p + ',ena') return false;
  const o = selOpts().find(o => o.k === 'hand'); if (o) answer(o); return !!o;
}
$('#game').addEventListener('click', e => {
  if (dragged) { dragged = false; return; }
  const q = s => e.target.closest(s), g = q('[data-g]'), h = q('[data-h]'), pk = q('[data-pk]'), gi = q('[data-gi]'), o = q('[data-o]'), l = q('[data-l]'), zi = q('[data-zi]');
  if (!M.G) return;
  if (g) return GACT[g.dataset.g]?.(g);
  if (o && M.req) return answer(M.req.r.opts[+o.dataset.o]);
  if (h && !M.board && bigPick()) { const c = M.G.P.flatMap(P => P.hand).find(c => c.u === +h.dataset.h); return c && infoDlg(c.id); }
  if (h || pk) {
    if (!M.req || (h && isDuo() && M.curtain)) { const c = h && M.G.P.flatMap(P => P.hand).find(c => c.u === +h.dataset.h); return c && infoDlg(c.id); }
    const k = h ? 'h' + h.dataset.h : pk.dataset.pk; if (!h && multiR(M.req.r)) return msTap(M.req.r, k); M.sel = M.sel === k ? null : k; return renderGame();
  }
  if (gi) return infoDlg(gi.dataset.gi);
  if (l) return tapLine(...l.dataset.l.split(',').map(Number));
  if (zi) { if (!toEna(zi)) zoneDlg(zi.dataset.zi); }
});
$('#game').addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const t = e.target.closest('[role=button][data-zi],[role=button][data-l]'); if (t) { e.preventDefault(); t.click(); } });
/* ドラッグで出す */
$('#game').addEventListener('pointerdown', e => {
  dragged = false; const h = e.target.closest('[data-h]'); if (!h || !M.req || (!M.board && bigPick())) return;
  const u = 'h' + h.dataset.h, x = e.clientX, y = e.clientY; let gh = null;
  const mv = e => {
    if (!gh) { if (Math.hypot(e.clientX - x, e.clientY - y) < 12 || !M.req || !M.req.r.opts.some(o => (o.k === 'play' || (o.k === 'hand' && M.req.r.act === 'charge')) && okey(o) === u)) return; M.sel = u; gh = h.cloneNode(true); gh.id = 'ghost'; renderGame(); document.body.append(gh); }
    gh.style.left = e.clientX + 'px'; gh.style.top = e.clientY + 'px'; e.preventDefault();
  };
  const up = e => {
    removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
    if (!gh) return; gh.remove(); dragged = true; setTimeout(() => (dragged = false), 50);
    const at = e.type === 'pointerup' && document.elementFromPoint(e.clientX, e.clientY), l = at && at.closest('[data-l]'), z = at && at.closest('.ez.go'); if (z) toEna(z); else if (l && l.classList.contains('go')) tapLine(...l.dataset.l.split(',').map(Number));
  };
  addEventListener('pointermove', mv, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});
