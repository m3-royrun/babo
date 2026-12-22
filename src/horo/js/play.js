/* ほろるーむ — play.js：対戦の準備と対戦画面
 * 試合の状態は「種（seed）＋選んだ答えの並び」で持つ（engine.js）。一手戻す・途中から再開・プレイ学習は、これを入れ直して再現する
 *   M … この端末で動いている試合。G … 共用ファイル（ログなど）が見る形（base.js）
 * オンライン対戦の子は、親から届いた盤面を表示するだけ（online.js） */
const MODES = {
  cpu: { label: ['あなた', 'CPU'], names: ['あなた', 'CPU'] },
  hot: { label: ['P1', 'P2'], names: ['P1', 'P2'] },
  duo: { label: ['P1', 'P2'], names: ['P1', 'P2'] },
  online: { label: ['あなた', '相手'], names: ['あなた', '相手'] },
};
const RANDOM = '__random', modeNow = () => document.querySelector('[name=mode]:checked')?.value || 'cpu';
const OPT = Object.assign({ lv: '1', fst: '', sp: '1', face: 0 }, store.get('opt', {}));
const myName0 = () => ((ME && (ME.display_name || ME.login_id)) || 'あなた').slice(0, 12);
function renderSetup() {
  const L = sortedDecks(), any = DECKS.length > 1, opts = (any ? `<option value="${RANDOM}">ランダム（登録してあるデッキから）</option>` : '') + L.map(d => `<option value="${esc(d.id)}">${esc(d.name)}${deckCheck(d).errs.length ? '（未完成）' : ''}</option>`).join('');
  const last = store.get('lastDecks', []), m = modeNow(), X = MODES[m], nm = store.get('vbsim.pnames', ['', '']);
  [0, 1].forEach(k => {
    const e = $('#sd' + k), v = e.value || last[k]; e.innerHTML = opts; e.value = L.some(d => d.id === v) || (v === RANDOM && any) ? v : any ? RANDOM : L[0]?.id || '';
    $(`#sd${k}l`).textContent = X.label[k] + 'のデッキ';
    const n = $('#sn' + k); n.placeholder = k === 0 && (m === 'cpu' || m === 'online') ? myName0() : X.names[k]; if (document.activeElement !== n) n.value = nm[k] || '';
  });
  $('#lvw').hidden = m !== 'cpu'; $('#fsw').hidden = m === 'online'; $('#slv').value = OPT.lv; $('#ssp').value = OPT.sp;
  $('#sfst').innerHTML = `<option value="">ランダム</option><option value="0">${X.names[0]}</option><option value="1">${X.names[1]}</option>`; $('#sfst').value = OPT.fst;
  $('#resume').innerHTML = G && !G.over && !G.online?.ended ? '<button data-view="game">対戦中の試合に戻る</button>' : store.get('game', null) ? '<button id="regame">途中の試合を再開</button>' : '';
  onlineSetup();
}
document.querySelectorAll('[name=mode]').forEach(r => r.addEventListener('change', renderSetup));
for (const [id, k] of [['#slv', 'lv'], ['#sfst', 'fst'], ['#ssp', 'sp']]) $(id).addEventListener('change', e => { OPT[k] = e.target.value; store.set('opt', OPT); });
$('#resume').addEventListener('click', e => { if (e.target.id !== 'regame') return; const s = store.get('game', null); if (s) { startGame(s.cfg, s.log); show('game'); } });
function pickDeck(v) {
  if (v !== RANDOM) return DECKS.find(d => d.id === v) || null;
  const pool = DECKS.filter(d => !deckCheck(d).errs.length); return pool.length ? pool[(Math.random() * pool.length) | 0] : null;
}
const newSeed = () => (Math.random() * 2 ** 32) >>> 0, newGid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8), pickFirst = f => (f === '' ? (Math.random() < 0.5 ? 0 : 1) : +f);
function makeCfg(mode, d0, d1, names, first) {
  const ids = [...new Set([...Object.keys(d0.cards), ...Object.keys(d1.cards)])];
  return { gid: newGid(), mode, lv: OPT.lv, seed: newSeed(), first: pickFirst(first), decks: [{ ...d0.cards }, { ...d1.cards }], did: [d0.id, d1.id], dn: [d0.name, d1.name], names, cards: ids.map(i => cardLine(card(i))) };
}
function startFrom(sel, mode, nm) { // うまくいかない理由（文）を返す
  const d = sel.map(pickDeck);
  if (!d[0] || !d[1]) return sel.includes(RANDOM) ? 'ランダムで選べる、50枚そろったデッキがありません' : 'デッキを選んでください';
  for (const x of d) { const k = deckCheck(x); if (k.errs.length) return `「${x.name}」は構築条件を満たしていません：${k.errs.join('、')}`; }
  startGame({ ...makeCfg(mode, d[0], d[1], [0, 1].map(k => nm[k] || (k === 0 && mode === 'cpu' ? myName0() : MODES[mode].names[k])), OPT.fst), from: { sel, nm } }); playStart(mode);
  if (sel[0] === RANDOM && mode === 'cpu') toast(`あなたのデッキ：${d[0].name}`);
  return '';
}
$('#sgo').addEventListener('click', () => {
  if (Online.active()) Online.leave();
  const nm = [0, 1].map(k => $('#sn' + k).value.replace(/[<>"`]/g, '').trim()), sel = [$('#sd0').value, $('#sd1').value]; store.set('vbsim.pnames', nm); store.set('lastDecks', sel);
  const e = startFrom(sel, modeNow(), nm); $('#serr').textContent = e; if (!e) show('game');
});

/* ========== 試合を動かす ========== */
const M = { id: 0, G: null };
/* プレイ履歴（16g-playhist.js）に出す値 */
const PLH_UNIT = { name: '残りハート', label: '残りハートの枚数' };
const playInfo = () => M.G && { lv: M.cfg && G.mode === 'cpu' ? (M.cfg.lv === '0' ? 'よわい' : 'ふつう') : '', names: M.G.names, decks: G.online ? [0, 1].map(k => (k === G.online.me ? Online.deckName() : '')) : M.cfg.dn, score: M.G.P.map(p => p.hearts.length), round: M.G.round ? `${M.G.round}ラウンド` : '', first: M.first0, why: M.G.reason };
const wait = ms => new Promise(r => setTimeout(r, ms * +OPT.sp));
const isDuo = () => !!G && G.mode === 'duo';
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
      M.req = null; M.sel = null; M.log.push([i, cpu ? 0 : 1]); keepGame(); return i;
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
const keepGame = () => { if (!G?.online) store.set('game', M.G.winner === null ? { cfg: M.cfg, log: M.log } : null); };
function finish() {
  G.over = { winner: M.G.winner }; M.req = null; M.hideWin = false; if (!G.online) { store.set('game', null); learnSend(); }
  playTick(); renderGame(); Online.sendState();
}
const canUndo = () => !!M.G && !G.online && M.log.some(x => x[1]);
function undo() {
  let i = M.log.length - 1; while (i >= 0 && !M.log[i][1]) i--; if (i < 0) return toast('これより前には戻れません');
  const { peek, hide } = M; startGame(M.cfg, M.log.slice(0, i)); Object.assign(M, { peek, hide });
}
function resign(p) { const X = M.G; M.id++; X.winner = 1 - p; X.reason = `${X.names[p]}が投了した`; X.phase = '決着'; X.say(X.reason); finish(); }
const answer = o => { const q = M.req; if (!q) return; const i = q.r.opts.indexOf(o); if (i < 0) return; M.req = null; M.curtain = false; M.holder = q.r.p; q.res(i); };
const okey = o => (o.k === 'ena' ? 'e' + o.i : o.u ? 'h' + o.u : o.c ? 'c' + o.c.u : '');
const selOpts = () => (M.req && M.sel ? M.req.r.opts.filter(o => okey(o) === M.sel) : []);
/* 下側に見せるプレイヤー。1台で2人分を動かす時は、いま操作する人の盤面が下に来る */
const viewer = () => (G.online ? G.online.me : G.mode === 'cpu' ? 0 : M.curtain || !M.req ? M.holder : M.req.r.p);
const logH = n => M.G.log.slice(-n).map(x => `<div class="p${x.p}${/^― /.test(x.t) ? ' rd' : ''}">${esc(x.t)}</div>`).join('');

/* 手札を必ず画面に収める：入りきらないときは、同じ幅ずつ重ねる */
function fitHand() {
  document.querySelectorAll('#game .hh, #game .picks').forEach(h => {
    const cs = [...h.children]; if (!cs.length) return;
    const W = h.clientWidth - 6, w = cs[0].offsetWidth, n = cs.length, step = n > 1 ? Math.min(w + 5, (W - w) / (n - 1)) : 0;
    cs.forEach((c, i) => (c.style.marginLeft = i ? step - w + 'px' : '0'));
  });
}
addEventListener('resize', () => view === 'game' && fitHand());
function handH(p, open) {
  const X = M.G, r = M.curtain ? null : M.req?.r, can = new Set(r && r.p === p ? r.opts.filter(o => o.u && ['hand', 'sk', 'play'].includes(o.k)).map(o => o.u) : []);
  if (!open) return X.P[p].hand.map(() => '<div class="hbk"></div>').join('');
  return X.P[p].hand.slice().sort((a, b) => cardOrd(X.d(a), X.d(b))).map(c => cardH(X.d(c), { cls: `${M.sel === 'h' + c.u ? 'sel' : ''} ${can.size && !can.has(c.u) ? 'no' : ''}`, attr: `data-h="${c.u}"` })).join('');
}
const recentH = () => { const L = M.G.log.slice(-2); return L.length ? `<button type="button" class="recent" data-g="log" aria-label="直近のできごと（タップでログを開く）">${L.map(x => `<div>${esc(x.t)}</div>`).join('')}</button>` : ''; };
const clockH = () => (G.online && !G.over && !G.online.ended ? '<div class="onclk"><span>残り <b id="gclk">--:--</b></span><span class="tc">この手 <b id="tclk">30</b>秒</span></div>' : '');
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
  return `<div class="winov pkov" role="dialog" aria-label="出す場所を選ぶ"${isDuo() && OPT.face && r.p === 1 ? ' style="rotate:180deg"' : ''}><div class="pkcard spcard">${clockH()}<div class="sphd">${c ? cardH(X.d(c), { attr: `data-gi="${esc(c.id)}"` }) : ''}<h3>${G.mode === 'cpu' || G.online ? '' : esc(X.names[r.p]) + '：'}${esc(r.text)}<br>どこに出しますか？</h3></div>
<div class="splist">${spotOpts(r).sort((a, b) => /ダブル/.test(a.label) - /ダブル/.test(b.label) || a.l - b.l).map(o => `<button data-o="${r.opts.indexOf(o)}">${im(o)}<b>第${o.l + 1}ライン</b><span>${esc(w(o))}</span></button>`).join('')}</div>
<div class="btns">${r.opts.filter(o => o.k !== 'play').map(o => `<button data-o="${r.opts.indexOf(o)}">${esc(o.label)}</button>`).join('')}<button data-g="board">盤面を確認</button>${canUndo() ? '<button data-g="undo" class="undo">↶ 戻る</button>' : ''}</div></div></div>`;
}
function pickH() {
  const r = bigPick(); if (!r || M.board) return ''; if (r.act === 'trigger') return spotH(r);
  const X = M.G, can = r.opts.filter(o => o.k === 'ena' || o.k === 'card'), so = selOpts()[0], sd = so?.c && X.d(so.c), show = r.show || [];
  const it = (c, o) => `<div>${cardH(X.d(c), { cls: o ? (okey(o) === M.sel ? 'sel' : '') : can.length ? 'no' : '', attr: o ? `data-pk="${okey(o)}"` : `data-gi="${esc(c.id)}"` })}<span>${esc(o?.k === 'ena' ? (o.e ? (o.e.used ? '使用済み' : '未使用') : (/（(使用済み|未使用)）$/.exec(o.label) || [])[1] || '') : X.d(c).n)}</span></div>`;
  const L = [...show.map(c => it(c, can.find(o => o.c === c))), ...can.filter(o => !show.includes(o.c)).sort((a, b) => cardOrd(X.d(a.c), X.d(b.c))).map(o => it(o.c, o))];
  return `<div class="winov pkov" role="dialog" aria-label="カードを選ぶ"${isDuo() && OPT.face && r.p === 1 ? ' style="rotate:180deg"' : ''}><div class="pkcard">${clockH()}<h3>${G.mode === 'cpu' || G.online ? '' : esc(X.names[r.p]) + '：'}${esc(r.text)}</h3>
<div class="pkgrid">${L.join('')}</div>
<div class="pktx">${sd ? `<b>${esc(sd.n)}</b>　${esc((gameCard(sd.id)?.text || '効果なし').replace(/\n/g, '　'))}` : can.length ? '<span class="mute">カードをタップして選んでください</span>' : ''}</div>
<div class="btns">${can.length ? `<button class="hot" ${so ? `data-o="${r.opts.indexOf(so)}"` : 'disabled'}>これにする</button><button ${sd ? `data-gi="${esc(sd.id)}"` : 'disabled'}>ⓘ 詳細</button>` : ''}${r.opts.filter(o => !can.includes(o)).map(o => `<button data-o="${r.opts.indexOf(o)}"${can.length ? '' : ' class="hot"'}>${esc(o.label)}</button>`).join('')}<button data-g="board">盤面を確認</button>${canUndo() ? '<button data-g="undo" class="undo">↶ 戻る</button>' : ''}</div></div></div>`;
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
<div class="btns">${canUndo() && !sd ? '<button data-g="undo" class="undo">↶ 戻る</button>' : ''}${so.map(did).join('')}${sd ? `<button data-gi="${esc(sd.id)}">ⓘ 詳細</button>` : ''}${(so.length && r.act === 'main' ? [] : btn).map((o, i) => did(o, so.length ? 1 : i)).join('')}</div>`;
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
/* 2人対面：操作する人が変わる時の「画面切り替え」 */
function switchH() {
  if (!M.curtain || !M.req) return '';
  const p = M.req.r.p, [n, o] = [p, 1 - p].map(k => esc(M.G.names[k]));
  return `<div class="winov" role="dialog" aria-label="画面切り替え"><div class="wincard"${p === 1 && OPT.face ? ' style="rotate:180deg"' : ''}><span class="wt">画面切り替え</span><b>${n} の番です</b><span class="sw">${o} は画面を見ないでね。<br>${n} が OK を押すと、手札が表示されます。</span><div class="btns"><button class="hot" data-g="swok">OK</button></div></div></div>`;
}
function renderGame() {
  if (view !== 'game') return;
  const root = $('#game'), X = M.G;
  if (!X || !G) { root.innerHTML = '<div class="wrap"><p>試合がありません。</p><button data-view="play">ホームへ戻る</button></div>'; return; }
  playTick(); if (G.online?.role === 'host') Online.queueState();
  const me = viewer(), op = 1 - me, shut = isDuo() && M.curtain, r = M.req?.r;
  const opn = G.over || (G.mode === 'cpu' && M.peek) || (G.mode === 'hot' && !M.hide);
  const pk = pickH(), pg = root.querySelector('.pkgrid,.splist'), py = pg?.scrollTop || 0;
  if (pk && !pg && $('.toast')) $('.toast').hidden = true; // 見出しに重ねない
  root.innerHTML = `<div class="tb ${isDuo() && OPT.face && me === 1 ? 'face' : ''}">${sbH(op, me)}<div class="ophand"><b>${esc(X.names[op])}の手札 ${X.P[op].hand.length}</b><div>${X.P[op].hand.slice().sort((a, b) => (opn ? cardOrd(X.d(a), X.d(b)) : 0)).map(c => (opn && c.id !== '?' ? `<button data-gi="${esc(c.id)}">${esc(X.d(c).n)}</button>` : '<i></i>')).join('')}</div></div>
${boardH(op, true)}<div class="mid5">${LN.map(l => `<div class="${X.bl === l ? 'on' : ''}">${X.bl === l ? 'バトル' : `第${l + 1}ライン`}</div>`).join('')}</div>${boardH(me, false)}
<div class="hh" aria-label="${esc(X.names[me])}の手札">${handH(me, !shut)}</div><div class="actbar ${r?.act === 'main' && !shut ? 'mainp' : ''}" aria-live="polite">${pk ? '' : clockH()}${actH()}</div>
<aside class="side"><b>ログ</b><div class="hlog">${logH(120)}</div></aside></div>${pk}${winH()}${switchH()}`;
  if (pk) root.querySelector('.pkgrid,.splist').scrollTop = py;
  fitHand(); const sd = root.querySelector('.side'); if (sd) sd.scrollTop = sd.scrollHeight; X.fresh = null; logFill();
}
/* 対戦中のログ（右上の「ログ」）。開いたまま試合が進んだら、中身も新しくする */
function logFill(end) {
  const l = $('#hlogv'); if (!l || !M.G) return;
  const low = end || l.scrollHeight - l.scrollTop - l.clientHeight < 40;
  l.innerHTML = logH(400) || '<div>まだありません</div>'; if (low) l.scrollTop = l.scrollHeight;
}
function logDlg() { FLIPNEXT = isDuo() && !!OPT.face && viewer() === 1; openDlg('<h3>対戦ログ</h3><div class="hlog hlb hlv" id="hlogv"></div><button value="x" class="pri">閉じる</button>'); logFill(true); }
function menuDlg() {
  openDlg(`<h3>メニュー</h3>${G.mode === 'hot' ? `<label class="ckl"><input type="checkbox" id="ghide"${M.hide ? ' checked' : ''}>操作していない側の手札を隠す</label>` : G.mode === 'cpu' ? `<label class="ckl"><input type="checkbox" id="gpeek"${M.peek ? ' checked' : ''}>CPUの手札を見る</label>` : isDuo() ? `<label class="ckl"><input type="checkbox" id="gface"${OPT.face ? ' checked' : ''}>向かい合って座る（P2の番は画面を上下逆にする）</label>` : ''}
<b>ログ</b><div class="hlog hlb" id="glog">${logH(400) || '<div>まだありません</div>'}</div>
<div class="row"><button value="x" class="pri">閉じる</button>${canUndo() ? '<button type="button" id="gundo">↶ 一手戻る</button>' : ''}<button type="button" id="gexit">ホームへ戻る</button>${G.over || G.online?.ended ? '' : '<button type="button" class="ng" id="gresign">投了</button>'}</div>`);
  const l = $('#glog'), on = (id, f) => { if ($(id)) $(id).onclick = f; }; l.scrollTop = l.scrollHeight;
  on('#ghide', e => { M.hide = e.target.checked; renderGame(); }); on('#gface', e => { OPT.face = e.target.checked ? 1 : 0; store.set('opt', OPT); renderGame(); }); on('#gpeek', e => { M.peek = e.target.checked; renderGame(); });
  on('#gundo', () => { dlg.close(); undo(); }); on('#gexit', () => { dlg.close(); show('play'); });
  on('#gresign', () => confirmDlg('投了しますか？', () => { if (!G || G.over) return; if (G.online?.role === 'child') return Online.send({ t: 'resign' }); resign(G.mode === 'cpu' || G.online ? 0 : M.req ? M.req.r.p : M.G.turn); }));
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
const infoDlg = id => { const c = gameCard(id); if (c) cardDlg(c); };
function tapLine(p, l) {
  const r = M.req?.r, X = M.G;
  if (r && !M.curtain) {
    const o = r.opts.find(o => o.k === 'line' && o.p === p && o.l === l); if (o) return answer(o);
    const s = r.p === p ? selOpts().filter(o => o.k === 'play' && o.l === l) : []; if (s.length === 1) return answer(s[0]); if (s.length) return toast('出し方が2つあります。下のボタンから選んでください');
  }
  const st = X.P[p].line[l]; if (!st) return; const k = gameCard(X.top(p, l).id);
  openDlg(`${k ? cardInfo(k) : ''}<p class="m0">いまのパワー <b>${X.pw(p, l)}</b>・コスト <b>${X.cost(p, l)}</b>・${st.down ? 'ダウンしている' : 'ダウンしていない'}</p>${st.cs.length > 1 ? `<b>下に重なっているカード</b><div class="zgrid">${st.cs.slice(0, -1).reverse().map(c => `<div>${cardH(X.d(c), { attr: `data-gi="${esc(c.id)}"` })}</div>`).join('')}</div>` : ''}<button value="x" class="pri">閉じる</button>`);
}
const GACT = {
  menu: menuDlg, log: logDlg, undo, zinfo: b => zoneDlg(b.dataset.z), rec: recThis,
  board() { M.board = true; renderGame(); }, pick() { M.board = false; renderGame(); },
  seeboard() { M.hideWin = true; renderGame(); }, seewin() { M.hideWin = false; renderGame(); },
  swok() { if (!M.req) return; M.curtain = false; M.holder = M.req.r.p; renderGame(); },
  exit() { const fin = G.over || G.online?.ended; if (G.online && fin) Online.leave(); if (fin) { M.id++; M.G = G = null; } show('play'); },
  again() { const f = M.cfg.from, m = M.cfg.mode; if (!f || startFrom(f.sel, m, f.nm)) { startGame({ ...M.cfg, gid: newGid(), seed: newSeed(), first: pickFirst(OPT.fst) }); playStart(m); } renderGame(); },
};
/* 選んでいる手札をエナゾーンに置く（スワイプで離した時・選んでからエナゾーンをタップした時） */
function toEna(z) {
  const r = M.req?.r; if (!r || M.curtain || r.act !== 'charge' || z.dataset.zi !== r.p + ',ena') return false;
  const o = selOpts().find(o => o.k === 'hand'); if (o) answer(o); return !!o;
}
let dragged = false;
$('#game').addEventListener('click', e => {
  if (dragged) { dragged = false; return; }
  const q = s => e.target.closest(s), g = q('[data-g]'), h = q('[data-h]'), pk = q('[data-pk]'), gi = q('[data-gi]'), o = q('[data-o]'), l = q('[data-l]'), zi = q('[data-zi]');
  if (!M.G) return;
  if (g) return GACT[g.dataset.g]?.(g);
  if (o && M.req) return answer(M.req.r.opts[+o.dataset.o]);
  if (h || pk) {
    if (!M.req || (h && isDuo() && M.curtain)) { const c = h && M.G.P.flatMap(P => P.hand).find(c => c.u === +h.dataset.h); return c && infoDlg(c.id); }
    const k = h ? 'h' + h.dataset.h : pk.dataset.pk; M.sel = M.sel === k ? null : k; return renderGame();
  }
  if (gi) return infoDlg(gi.dataset.gi);
  if (l) return tapLine(...l.dataset.l.split(',').map(Number));
  if (zi) { if (!toEna(zi)) zoneDlg(zi.dataset.zi); }
});
$('#game').addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const t = e.target.closest('[role=button][data-zi],[role=button][data-l]'); if (t) { e.preventDefault(); t.click(); } });
$('#dlg').addEventListener('click', e => { const g = e.target.closest('[data-gi]'); if (g) { e.preventDefault(); infoDlg(g.dataset.gi); } });
/* ドラッグで出す */
$('#game').addEventListener('pointerdown', e => {
  dragged = false; const h = e.target.closest('[data-h]'); if (!h || !M.req) return;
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
