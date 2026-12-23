/* デッキを組むカードゲームの共通部分 — d-play.js：対戦の準備・決着・メニュー */
const OPT = Object.assign({ lv: '1', fst: '', sp: '1', face: 0 }, store.get('opt', {}));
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
for (const [id, k] of [['#slv', 'lv'], ['#sfst', 'fst'], ['#ssp', 'sp']]) $(id).addEventListener('change', e => { OPT[k] = e.target.value; store.set('opt', OPT); });
function pickDeck(v) {
  if (v !== RANDOM) return DECKS.find(d => d.id === v) || null;
  const pool = DECKS.filter(d => !deckCheck(d).errs.length); return pool.length ? pool[(Math.random() * pool.length) | 0] : null;
}
const newSeed = () => (Math.random() * 2 ** 32) >>> 0, newGid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8), pickFirst = f => (f === '' ? (Math.random() < 0.5 ? 0 : 1) : +f);
function makeCfg(mode, d0, d1, names, first) {
  const ids = [...new Set([...Object.keys(d0.cards), ...Object.keys(d1.cards)])];
  return { v: 2, gid: newGid(), mode, lv: OPT.lv, seed: newSeed(), first: pickFirst(first), decks: [{ ...d0.cards }, { ...d1.cards }], did: [d0.id, d1.id], dn: [d0.name, d1.name], names, cards: ids.map(i => cardLine(card(i))) };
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
const wait = ms => new Promise(r => setTimeout(r, ms * +OPT.sp));
const isDuo = () => !!G && G.mode === 'duo';
function finish() {
  G.over = { winner: M.G.winner }; M.req = null; M.hideWin = false; if (!G.online) { store.set('game', null); learnSend(); }
  playTick(); renderGame(); Online.sendState();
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
/* 2人対面：操作する人が変わる時の「画面切り替え」 */
function switchH() {
  if (!M.curtain || !M.req) return '';
  const p = M.req.r.p, [n, o] = [p, 1 - p].map(k => esc(M.G.names[k]));
  return `<div class="winov" role="dialog" aria-label="画面切り替え"><div class="wincard"${p === 1 && OPT.face ? ' style="rotate:180deg"' : ''}><span class="wt">画面切り替え</span><b>${n} の番です</b><span class="sw">${o} は画面を見ないでね。<br>${n} が OK を押すと、手札が表示されます。</span><div class="btns"><button class="hot" data-g="swok">OK</button></div></div></div>`;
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
const infoDlg = id => { const c = gameCard(id); if (c) cardDlg(c); };
const GACT = {
  menu: menuDlg, log: logDlg, undo, zinfo: b => zoneDlg(b.dataset.z), rec: recThis,
  mok() { const r = M.req?.r, o = r && r.opts.find(o => okey(o) === M.ms[0]); if (!o || !msOk(r)) return; M.plan = Object.assign(M.ms.slice(1), { act: r.act }); answer(o); }, // まとめて選んだ時（ほろるーむ）
  board() { M.board = true; renderGame(); }, pick() { M.board = false; renderGame(); },
  seeboard() { M.hideWin = true; renderGame(); }, seewin() { M.hideWin = false; renderGame(); },
  swok() { if (!M.req) return; M.curtain = false; M.holder = M.req.r.p; renderGame(); },
  exit() { const fin = G.over || G.online?.ended; if (G.online && fin) Online.leave(); if (fin) { M.id++; M.G = G = null; } show('play'); },
  again() { const f = M.cfg.from, m = M.cfg.mode; if (!f || startFrom(f.sel, m, f.nm)) { startGame({ ...M.cfg, gid: newGid(), seed: newSeed(), first: pickFirst(OPT.fst) }); playStart(m); } renderGame(); },
};
let dragged = false;
