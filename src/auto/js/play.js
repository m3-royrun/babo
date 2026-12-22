/* おとるーむ — play.js：対戦の準備と対戦画面
 * 試合の状態は「種（seed）＋答えの並び」で持つ（engine.js）。一手戻す・途中から再開は、これを入れ直して再現する
 *   M … この端末で動いている試合（M.sel … 選んでいるカード：手札は u の集まり / M.at … 舞台のカード u か 'k'＝機士） */
const MODES = {
  cpu: { label: ['あなた', 'CPU'], names: ['あなた', 'CPU'] }, hot: { label: ['P1', 'P2'], names: ['P1', 'P2'] },
  duo: { label: ['P1', 'P2'], names: ['P1', 'P2'] }, online: { label: ['あなた', '相手'], names: ['あなた', '相手'] },
};
const RANDOM = '__random', modeNow = () => document.querySelector('[name=mode]:checked')?.value || 'cpu';
const OPT = Object.assign({ lv: '1', sp: '1', face: 0 }, store.get('opt', {}));
const myName0 = () => ((ME && (ME.display_name || ME.login_id)) || 'あなた').slice(0, 12);
const cleanName = s => String(s || '').replace(/[\u0000-\u001f\u007f<>"`]/g, '').trim().slice(0, 12);
function renderSetup() {
  const m = modeNow(), X = MODES[m], nm = store.get('vbsim.pnames', ['', '']), last = store.get('lastDecks', ['alberio', 'richelle']), opts = `<option value="${RANDOM}">ランダム</option>` + DECKS.map(d => `<option value="${esc(d.id)}">${esc(d.name)}（難易度${'✦'.repeat(Math.min(5, ENT[d.id].lv || 1))}）</option>`).join('');
  [0, 1].forEach(k => {
    const e = $('#sd' + k), v = (e.options.length > 1 && e.value) || last[k]; e.innerHTML = opts; e.value = DECKS.some(d => d.id === v) ? v : RANDOM; $(`#sd${k}l`).textContent = X.label[k] + 'の機士';
    const n = $('#sn' + k); n.placeholder = k === 0 && (m === 'cpu' || m === 'online') ? myName0() : X.names[k]; if (document.activeElement !== n) n.value = nm[k] || '';
  });
  $('#lvw').hidden = m !== 'cpu'; $('#slv').value = OPT.lv; $('#ssp').value = OPT.sp;
  $('#resume').innerHTML = G && !G.over && !G.online?.ended ? '<button data-view="game">対戦中の試合に戻る</button>' : store.get('game', null) ? '<button id="regame">途中の試合を再開</button>' : '';
  setupHint(); onlineSetup();
}
function setupHint() { // 選んだ機士の効果と、先攻
  const ks = [0, 1].map(k => ENT[$('#sd' + k).value]), on = modeNow() === 'online';
  $('#khint').innerHTML = ks.slice(0, on ? 1 : 2).map((e, k) => (e ? `<button type="button" class="kh" data-kh="${k}"><b>${esc(e.n)}</b><span>${esc(e.x1 || descFx(e.f1) || '効果を確認中')}</span></button>` : '')).join('') + (!on && ks[0] && ks[1] && ks[0] !== ks[1] ? `<p class="mute m0 fs13">先攻：${esc(ks[firstOf(ks, [0, 1])].n)}（速度の高い機士が先攻です）</p>` : '');
}
document.querySelectorAll('[name=mode]').forEach(r => r.addEventListener('change', renderSetup));
for (const [id, k] of [['#slv', 'lv'], ['#ssp', 'sp']]) $(id).addEventListener('change', e => { OPT[k] = e.target.value; store.set('opt', OPT); });
['#sd0', '#sd1'].forEach(s => $(s).addEventListener('change', setupHint));
$('#khint').addEventListener('click', e => { const b = e.target.closest('[data-kh]'), c = b && card($('#sd' + b.dataset.kh).value); if (c) cardDlg(c); });
$('#resume').addEventListener('click', e => { if (e.target.id !== 'regame') return; const s = store.get('game', null); if (s) { startGame(s.cfg, s.log); show('game'); } });
const newSeed = () => (Math.random() * 2 ** 32) >>> 0;
/* 機士カードは各1枚なので、2人が同じ機士を使うことはできない */
function pickKishi(a, b) { const L = DECKS.map(d => d.id), rnd = no => { const R = L.filter(x => x !== no); return R[(Math.random() * R.length) | 0]; }; if (a === RANDOM && b === RANDOM) a = rnd(); if (a === RANDOM) a = rnd(b); if (b === RANDOM) b = rnd(a); return [a, b]; }
function startFrom(sel, mode, nm) { // うまくいかない理由（文）を返す
  if (DECKS.length < 2) return 'カード情報がまだ届いていません'; const k = pickKishi(...sel); if (!k.every(x => ENT[x]?.t === 'M')) return '機士を選んでください'; if (k[0] === k[1]) return '機士カードは1枚ずつなので、2人が同じ機士は選べません';
  startGame({ mode, lv: OPT.lv, seed: newSeed(), kishi: k, names: [0, 1].map(i => nm[i] || (i === 0 && mode === 'cpu' ? myName0() : MODES[mode].names[i])), cards: ENT, from: { sel, nm } }); playStart(mode); return '';
}
$('#sgo').addEventListener('click', () => {
  if (Online.active()) return; const nm = [0, 1].map(k => cleanName($('#sn' + k).value)), sel = [$('#sd0').value, $('#sd1').value]; store.set('vbsim.pnames', nm); store.set('lastDecks', sel);
  const e = startFrom(sel, modeNow(), nm); $('#serr').textContent = e; if (!e) show('game');
});

/* ========== 試合を動かす ========== */
const M = { id: 0, G: null };
/* プレイ履歴（16g-playhist.js）に出す値 */
const PLH_UNIT = { name: '残りライフ', label: '残りライフ' };
const playInfo = () => M.G && { lv: M.cfg && G.mode === 'cpu' ? (M.cfg.lv === '0' ? 'よわい' : 'ふつう') : '', names: M.G.names, decks: M.G.P.map(p => M.G.db[p.k]?.n || ''), score: M.G.P.map(p => p.life), round: M.G.round ? `${M.G.round}ターン` : '', first: M.G.first, why: M.G.reason };
const wait = ms => new Promise(r => setTimeout(r, ms * +OPT.sp)), isDuo = () => !!G && G.mode === 'duo';
const EVMS = { start: 300, turn: 600, use: 450, ene: 450, atk: 950, hit: 450, heal: 250, summon: 650, awaken: 1500, end: 200 };
const clearSel = () => { M.sel = new Set(); M.at = null; };
function startGame(cfg, log = []) {
  const id = ++M.id, db = structuredClone(cfg.cards), rep = log.slice(); clearSel();
  Object.assign(M, { cfg, log: [], req: null, holder: firstOf(db, cfg.kishi), curtain: false, board: false, peek: false, hide: false, hideWin: false, recd: false });
  G = { mode: cfg.mode, over: null, online: cfg.mode === 'online' ? { role: 'host', me: 0, ended: '' } : null };
  const live = () => id === M.id, never = new Promise(() => {});
  M.G = new Game(cfg, db, {
    async ask(r) {
      if (!live()) return never; if (rep.length) { const x = rep.shift(); M.log.push(x); M.holder = r.p; return x[0]; }
      let a; const cpu = cfg.mode === 'cpu' && r.p === 1;
      if (cpu) { renderGame(); await wait(r.act === 'main' ? 650 : 250); if (!live()) return never; a = Cpu.pick(M.G, r, +cfg.lv); }
      else if (G.online && r.p === 1) a = await Online.askRemote(r);
      else a = await new Promise(res => { M.req = { r, res }; clearSel(); M.board = false; M.curtain = cfg.mode === 'duo' && M.holder !== r.p; keepGame(); Online.asked(); renderGame(); });
      if (!live()) return never; M.req = null; M.log.push([a, cpu ? 0 : 1]); keepGame(); return a;
    },
    async ev(k, d) { if (!live()) return never; if (rep.length) return; if (k === 'over') return finish(); renderGame(); banner(k, d); Online.sendCut(k, d); await wait(EVMS[k] || 100); if (!live()) return never; },
  });
  M.G.play().catch(e => { console.error(e); ERRLOG.push(String(e?.message || e)); if (!live()) return; store.set('game', null); M.id++; M.G = G = null; show('play'); toast('試合を続けられませんでした。もう一度始めてください'); });
}
const keepGame = () => { if (!G?.online) store.set('game', M.G.winner === null ? { cfg: M.cfg, log: M.log } : null); };
function finish() { G.over = { winner: M.G.winner }; M.req = null; M.hideWin = false; if (!G.online) store.set('game', null); playTick(); renderGame(); Online.sendState(); }
const canUndo = () => !!M.G && !G.online && M.log.some(x => x[1]);
function undo() { let i = M.log.length - 1; while (i >= 0 && !M.log[i][1]) i--; if (i < 0) return toast('これより前には戻れません'); const { peek, hide } = M; startGame(M.cfg, M.log.slice(0, i)); Object.assign(M, { peek, hide }); }
function resign(p) { const X = M.G; M.id++; X.winner = 1 - p; X.reason = `${X.names[p]}が投了した`; X.phase = '決着'; X.say(-1, X.reason); finish(); }
const answer = a => { const q = M.req; if (!q) return; if (!M.G.valid(q.r, a)) return toast('その選び方はできません'); M.req = null; M.curtain = false; M.holder = q.r.p; clearSel(); q.res(a); };
/* 下側に見せるプレイヤー。1台で2人分を動かす時は、いま操作する人の盤面が下に来る */
const viewer = () => (G.online ? G.online.me : G.mode === 'cpu' ? 0 : M.curtain || !M.req ? M.holder : M.req.r.p);
const reqNow = () => (M.curtain || G.over || G.online?.ended ? null : M.req?.r);

/* ========== 描画 ========== */
const logH = n => M.G.log.slice(-n).map(x => `<div class="p${x.p}${/^― /.test(x.t) ? ' rd' : ''}">${esc(x.t)}</div>`).join('');
const recentH = () => { const L = M.G.log.slice(-2); return L.length ? `<button type="button" class="recent" data-g="log" aria-label="直近のできごと（タップでログを開く）">${L.map(x => `<div>${esc(x.t)}</div>`).join('')}</button>` : ''; };
const clockH = () => (G.online && !G.over && !G.online.ended ? '<div class="onclk"><span>残り <b id="gclk">--:--</b></span><span>この手 <b id="tclk">--</b>秒</span></div>' : '');
const handOrd = X => (a, b) => { const v = X.val(a), w = X.val(b); return v.x - w.x || v.no - w.no || (v.at < w.at ? 1 : v.at > w.at ? -1 : 0) || a.u - b.u; };
function stageH(p) {
  const X = M.G, P = X.P[p], r = reqNow(), my = r && r.p === p && r.act === 'main';
  return `<div class="stg${X.turn === p && !G.over ? ' on' : ''}" aria-label="${esc(X.names[p])}の舞台">${Array.from({ length: STAGE_MAX }, (_, i) => {
    const c = P.stage[i]; if (!c) return '<div class="sl"></div>'; const e = X.effOf(c), go = my && !X.canUse(p, c.u), s = shortFx(e.fx);
    return `<div class="sl">${cardH(X.db, c, { cls: `${c.rest ? 'rs' : ''} ${go ? 'go' : ''} ${M.at === c.u ? 'sel' : ''} ${X.fresh === c.u ? 'new' : ''}`, attr: `data-s="${p},${c.u}"`, fx: `${e.up ? '✦' : ''}${e.cost ? `<i>${e.cost}</i>` : ''}${esc(s || '確認中')}` })}${c.rest ? '<span class="rt">レスト</span>' : ''}</div>`;
  }).join('')}</div>`;
}
function infoH(p, top) {
  const X = M.G, P = X.P[p], r = reqNow(), go = r && r.p === p && r.act === 'main' && !X.canKishi(p), lp = Math.round((P.life / LIFE_MAX) * 100);
  const open = G.over || (G.mode === 'cpu' && M.peek) || (G.mode === 'hot' && !M.hide);
  return `<div class="inf${top ? ' op' : ''}"><div class="kw">${cardH(X.db, { id: P.k }, { cls: `${P.rest ? 'rs' : ''} ${P.aw ? 'awk' : ''} ${go ? 'go' : ''} ${M.at === 'k' && r?.p === p ? 'sel' : ''}`, attr: `data-k="${p}"`, aw: P.aw })}</div>
<div class="lf"><div class="lr"><b class="${P.life <= 5 ? 'low' : ''}">${P.life}</b><span>${esc(X.names[p])}${P.aw ? ' <em>覚醒</em>' : ''}</span></div><div class="lb0"><i style="width:${lp}%"></i></div>${top ? `<div class="oph">${P.hand.slice().sort(open && P.hand.every(c => X.db[c.id]) ? handOrd(X) : () => 0).map(c => (open && X.db[c.id] ? `<button type="button" data-gi="${esc(c.id)}">${esc(noStr(X.d(c)))}</button>` : '<i></i>')).join('')}<small>${P.hand.length}枚</small></div>` : `<div class="kfx">${esc(shortFx(X.kEff(p).fx) || '効果を確認中')}</div>`}</div>
<button type="button" class="ez" data-z="ene,${p}" aria-label="${esc(X.names[p])}のエネルギー${P.ene.length}枚。押すと一覧"><small>エネルギー</small><b>${P.ene.length}</b><span>${P.ene.slice(-7).map(c => `<i class="k${X.d(c).at}">${X.d(c).no}</i>`).join('')}</span></button></div>`;
}
function midH() {
  const X = M.G, t = X.trash[X.trash.length - 1], s = X.side();
  return `<div class="mid0"><div class="trk" role="img" aria-label="舞台結界：${s ? ATN[s] + '舞台' : '均衡'}（${Math.abs(X.mk)}）"><b class="kC${s === 'C' ? ' on' : ''}">狂</b>${Array.from({ length: TRACK_MAX * 2 + 1 }, (_, i) => { const v = i - TRACK_MAX; return `<i class="${v < 0 ? 'c' : v > 0 ? 'k' : 'z'}${v === X.mk ? ' on' : ''}"></i>`; }).join('')}<b class="kK${s === 'K' ? ' on' : ''}">煌</b></div>
<div class="pl"><small>山札</small><b>${X.deck.length}</b></div><button type="button" class="pl" data-z="trash" aria-label="捨て札${X.trash.length}枚。押すと一覧"><small>捨て札</small><b>${X.trash.length}</b>${t ? `<i class="k${X.d(t).at || X.d(t).t}">${X.d(t).no || 'X'}</i>` : ''}</button></div>`;
}
function handH(p, open) {
  const X = M.G, r = reqNow(), can = r && r.p === p && r.act === 'pick' && r.from === 'hand' ? new Set(r.us) : null;
  if (!open) return X.P[p].hand.map(() => '<div class="hbk"></div>').join('');
  return X.P[p].hand.slice().sort(handOrd(X)).map(c => cardH(X.db, c, { cls: `${M.sel.has(c.u) ? 'sel' : ''} ${can && !can.has(c.u) ? 'no' : ''}`, attr: `data-h="${c.u}"` })).join('');
}
/* 舞台・エネルギー・捨て札から選ぶ場面と、数字の増減は、盤面の上に大きく出す */
const bigPick = () => { const r = reqNow(); return r && ((r.act === 'pick' && r.from !== 'hand') || r.act === 'choice') ? r : null; };
const zoneOf = (X, r) => ({ ene: X.P[r.p].ene, oene: X.P[1 - r.p].ene, stage: X.P[r.p].stage, ostage: X.P[1 - r.p].stage, trash: X.trash, hand: X.P[r.p].hand })[r.from || 'hand'];
function pickH() {
  const r = bigPick(); if (!r || M.board) return ''; const X = M.G, cs = r.us.map(u => zoneOf(X, r).find(c => c.u === u)).filter(Boolean), ch = r.act === 'choice', one = M.sel.size === 1 && X.d(cs.find(c => M.sel.has(c.u)) || cs[0]);
  if (!ch && r.from !== 'stage' && r.from !== 'ostage') cs.sort(handOrd(X));
  return `<div class="winov pkov" role="dialog" aria-label="選ぶ"${isDuo() && OPT.face && r.p === 1 ? ' style="rotate:180deg"' : ''}><div class="pkcard">${clockH()}<h3>${G.mode === 'cpu' || G.online ? '' : esc(X.names[r.p]) + '：'}${esc(r.text)}</h3><div class="pkgrid">${cs.map(c => `<div>${cardH(X.db, c, { cls: M.sel.has(c.u) ? 'sel' : '', attr: ch ? '' : `data-pk="${c.u}"` })}${c.rest ? '<small>レスト</small>' : ''}</div>`).join('')}</div>
<div class="pktx">${ch ? '' : one && r.n === 1 ? `<b>${esc(one.n)}</b>　${esc(one.x1 || descFx(one.f1) || '')}` : `<span class="mute">${r.n > 1 ? `あと${r.n - M.sel.size}枚` : 'カードをタップして選んでください'}</span>`}</div>
<div class="btns">${ch ? r.opts.map((o, i) => `<button class="hot" data-ch="${i}">${esc(o.label)}</button>`).join('') : `<button class="hot" data-g="pkok"${M.sel.size === r.n ? '' : ' disabled'}>これにする</button>${r.n > 1 || r.from === 'ene' ? '<button data-g="auto">おまかせ</button>' : ''}`}<button data-g="board">盤面を確認</button>${canUndo() ? '<button data-g="undo" class="undo">↶ 戻る</button>' : ''}</div></div></div>`;
}
/* 操作の欄 */
function actH() {
  const X = M.G, r = M.req?.r, bt = (g, t, c = '') => `<button data-g="${g}"${c ? ` class="${c}"` : ''}>${t}</button>`;
  if (G.online?.ended) return `<div class="q">${esc(G.online.ended)}</div><div class="btns">${bt('exit', 'ホームへ戻る', 'hot')}</div>`;
  if (G.over) return `<div class="q">${G.over.winner === 2 ? '引き分け' : `${esc(X.names[G.over.winner])}の勝ち`}（${esc(X.reason)}）</div><div class="btns">${bt('seewin', '結果を見る', 'hot')}${bt('exit', 'ホームへ戻る')}</div>`;
  if (!r || M.curtain) return `${recentH()}<div class="q opq"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>${esc(X.names[X.turn])} のターン・${esc(X.phase)}</div>`;
  const un = canUndo() ? bt('undo', '↶ 戻る', 'undo') : '', q = t => `<div class="q">${G.mode === 'cpu' || G.online ? '' : esc(X.names[r.p]) + '：'}${t}</div>`;
  if (bigPick()) return `${q(esc(r.text))}<div class="btns">${bt('pick', '選択に戻る', 'hot')}</div>`;
  if (r.act === 'pick') return `${q(esc(r.text))}<div class="sdt mute">あと${Math.max(0, r.n - M.sel.size)}枚</div><div class="btns"><button class="hot" data-g="pkok"${M.sel.size === r.n ? '' : ' disabled'}>これにする</button>${bt('auto', 'おまかせ')}${un}</div>`;
  const p = r.p;
  if (M.at !== null) { // 舞台のカードか機士を選んでいる
    const k = M.at === 'k', c = k ? null : X.find(p, 'stage', M.at), d = k ? X.db[X.P[p].k] : X.d(c), e = k ? X.kEff(p) : X.effOf(c), no = k ? X.canKishi(p) : X.canUse(p, c.u), tx = k ? (X.P[p].aw ? d.x2 : d.x1) : e.up ? d.x2 : d.x1;
    return `<div class="sdt"><b>${esc(d.n)}</b>${e.up ? ' ✦強化' : ''}　${esc(tx || descFx(e.fx) || '効果を確認中です')}</div>${no ? `<div class="sdt ngt">${esc(no)}</div>` : ''}<div class="btns">${`<button class="hot" data-g="use"${no ? ' disabled' : ''}>効果を使う${e.cost ? `（エネルギー${e.cost}）` : ''}</button>`}<button data-gi="${esc(k ? X.P[p].k : c.id)}">ⓘ 詳細</button>${bt('clr', 'やめる')}</div>`;
  }
  const us = [...M.sel]; if (us.length) {
    const R = X.roles(p, us), B = []; if (R.res) B.push(`<button class="hot" data-role="res">共鳴召喚<small>${esc(X.d(X.find(p, 'hand', R.res.put)).n)}</small></button>`);
    if (R.atk) B.push(`<button class="hot" data-role="atk">直接攻撃<small>${R.atk.dmg}ダメージ${R.atk.heal ? '・1回復' : ''}</small></button>`); if (R.ene) B.push(`<button class="hot" data-role="ene">エネルギー変換<small>+${R.ene.n}${R.ene.draw ? '・1枚引く' : ''}</small></button>`);
    const one = us.length === 1 && X.find(p, 'hand', us[0]), d = one && X.d(one);
    return `<div class="sdt">${one ? `<b>${esc(d.n)}</b>　${esc(d.x1 || descFx(d.f1) || '効果を確認中です')}` : B.length ? `${us.length}枚で役ができます` : `${us.length}枚：まだ役になっていません（同じ数字3枚か、連番3〜6枚）`}</div><div class="btns">${B.join('')}${one ? `<button data-gi="${esc(one.id)}">ⓘ 詳細</button>` : ''}${bt('clr', '選び直す')}</div>`;
  }
  return `${recentH()}<div class="sdt mute">手札を選ぶと役ができます。光っているカードは効果が使えます</div><div class="btns">${bt('end', 'ターン終了', 'endm')}${X.canKishi(p) ? '' : bt('kishi', '機士の効果')}${un}</div>`;
}
const sbH = (up, bot) => { const X = M.G, now = p => (X.turn === p && X.round && !G.over ? 'now' : ''), pn = p => `${X.round ? `<i class="fst">${X.first === p ? '先' : '後'}</i>` : ''}${esc(X.names[p])}`; return `<div class="sb"><button class="menu" data-g="menu" aria-label="メニュー">≡</button><div class="pn ${now(up)}">${pn(up)}</div><div class="mid"><b>${X.round ? `ターン${X.round}` : '準備'}</b>${G.over ? '試合終了' : esc(X.phase)}</div><div class="pn r ${now(bot)}">${pn(bot)}</div><button class="lgb" data-g="log">ログ</button></div>`; };
function winH() {
  if (M.hideWin) return ''; if (G.online?.ended) return `<div class="winov" role="dialog" aria-label="対戦終了"><div class="wincard"><span class="wt">対戦終了</span><b>${esc(G.online.ended)}</b><div class="btns"><button class="hot" data-g="exit">ホームへ戻る</button><button data-g="seeboard">盤面を見る</button></div></div></div>`;
  if (!G.over) return ''; const X = M.G, w = G.over.winner, dr = w === 2, msg = `<span class="wt">試合終了</span><b>${dr ? '引き分け' : esc(X.names[w]) + 'の勝利！'}</b><span class="ws">${esc(X.reason)}</span>`;
  return `<div class="winov" role="dialog" aria-label="試合終了"><div class="wincard">${isDuo() && OPT.face ? `<div class="wflip">${msg}</div>` : ''}${msg}<div class="btns">${G.online ? '' : '<button class="hot" data-g="again">もう一度</button>'}<button data-g="exit"${G.online ? ' class="hot"' : ''}>ホームへ戻る</button><button data-g="seeboard">盤面を見る</button>${G.mode === 'hot' || dr ? '' : `<button data-g="rec"${M.recd ? ' disabled' : ''}>${M.recd ? '記録しました' : '対戦記録に残す'}</button>`}${canUndo() ? '<button data-g="undo" class="undo">↶ 一手戻る</button>' : ''}</div></div></div>`;
}
function switchH() { if (!M.curtain || !M.req || G.over) return ''; const p = M.req.r.p, [n, o] = [p, 1 - p].map(k => esc(M.G.names[k])); return `<div class="winov" role="dialog" aria-label="画面切り替え"><div class="wincard"${p === 1 && OPT.face ? ' style="rotate:180deg"' : ''}><span class="wt">画面切り替え</span><b>${n} の番です</b><span class="sw">${o} は画面を見ないでね。<br>${n} が OK を押すと、手札が表示されます。</span><div class="btns"><button class="hot" data-g="swok">OK</button></div></div></div>`; }
/* 手札を必ず画面に収める：入りきらないときは、同じ幅ずつ重ねる */
function fitHand() { document.querySelectorAll('#game .hh').forEach(h => { const cs = [...h.children]; if (!cs.length) return; const W = h.clientWidth - 6, w = cs[0].offsetWidth, n = cs.length, st = n > 1 ? Math.min(w + 4, (W - w) / (n - 1)) : 0; cs.forEach((c, i) => (c.style.marginLeft = i ? st - w + 'px' : '0')); }); }
addEventListener('resize', () => view === 'game' && fitHand());
function renderGame() {
  if (view !== 'game') return; const root = $('#game'), X = M.G;
  if (!X || !G) { root.innerHTML = '<div class="wrap"><p>試合がありません。</p><button data-view="play">ホームへ戻る</button></div>'; return; }
  playTick(); if (G.online?.role === 'host') Online.queueState(); const me = viewer(), op = 1 - me, pk = pickH(), py = root.querySelector('.pkgrid')?.scrollTop || 0;
  root.innerHTML = `<div class="tb ${isDuo() && OPT.face && me === 1 ? 'face' : ''}">${sbH(op, me)}${infoH(op, true)}${stageH(op)}${midH()}${stageH(me)}${infoH(me, false)}<div class="hh" aria-label="${esc(X.names[me])}の手札">${handH(me, !(isDuo() && M.curtain))}</div><div class="actbar" aria-live="polite">${pk ? '' : clockH()}${actH()}</div><aside class="side"><b>ログ</b><div class="hlog">${logH(120)}</div></aside></div>${pk}${winH()}${switchH()}`;
  if (pk) root.querySelector('.pkgrid').scrollTop = py; fitHand(); const sd = root.querySelector('.side'); if (sd) sd.scrollTop = sd.scrollHeight; X.fresh = null; logFill();
}
/* 大きな知らせ（直接攻撃・覚醒・ターンの始まり） */
let bnT;
function banner(k, d) {
  const X = M.G; if (view !== 'game' || !X || !+OPT.sp) return; const t = k === 'turn' ? [X.names[d.p] + ' のターン', ''] : k === 'atk' ? ['直接攻撃', `${d.n}ダメージ`] : k === 'awaken' ? ['覚醒', d.n] : null; if (!t) return;
  $('.bn')?.remove(); const e = document.createElement('div'); e.className = 'bn ' + k; const ms = EVMS[k] * +OPT.sp; e.style.setProperty('--ms', ms + 'ms'); e.innerHTML = `<div><b>${esc(t[0])}</b>${t[1] ? `<span>${esc(t[1])}</span>` : ''}</div>`; document.body.appendChild(e); clearTimeout(bnT); bnT = setTimeout(() => e.remove(), ms);
}
function logFill(end) { const l = $('#hlogv'); if (!l || !M.G) return; const low = end || l.scrollHeight - l.scrollTop - l.clientHeight < 40; l.innerHTML = logH(400) || '<div>まだありません</div>'; if (low) l.scrollTop = l.scrollHeight; }
function logDlg() { FLIPNEXT = isDuo() && !!OPT.face && viewer() === 1; openDlg('<h3>対戦ログ</h3><div class="hlog hlb" id="hlogv"></div><button value="x" class="pri">閉じる</button>'); logFill(true); }
const RULEH = '<details class="rl"><summary>ルールのまとめ</summary><ul><li>同じ属性・同じ数字を3枚：<b>共鳴召喚</b>。1枚を舞台に置き、ゆらぎがその属性へ数字ぶん動きます</li><li>同じ数字を3枚：<b>直接攻撃</b>。2ダメージ（同じ属性なら1回復）。創生を使うと、1枚につきダメージが1減ります</li><li>連番を3〜6枚：<b>エネルギー変換</b>。全部同じ属性なら1枚引きます</li><li>創生は好きな属性・数字になりますが、創生だけの役は作れません</li><li>舞台のカードは、舞台の属性が同じだと必ず強化効果（✦）になります</li><li>ターンの終わりに手札を3枚まで減らし、7枚になるまで引きます。エネルギーは7枚までです</li></ul></details>';
function menuDlg() {
  openDlg(`<h3>メニュー</h3>${G.mode === 'hot' ? `<label class="ckl"><input type="checkbox" id="ghide"${M.hide ? ' checked' : ''}>操作していない側の手札を隠す</label>` : G.mode === 'cpu' ? `<label class="ckl"><input type="checkbox" id="gpeek"${M.peek ? ' checked' : ''}>CPUの手札を見る</label>` : isDuo() ? `<label class="ckl"><input type="checkbox" id="gface"${OPT.face ? ' checked' : ''}>向かい合って座る（P2の番は画面を上下逆にする）</label>` : ''}${RULEH}
<div class="row"><button value="x" class="pri">閉じる</button>${canUndo() ? '<button type="button" id="gundo">↶ 一手戻る</button>' : ''}<button type="button" id="gexit">ホームへ戻る</button>${G.over || G.online?.ended ? '' : '<button type="button" class="ng" id="gresign">投了</button>'}</div>`);
  const on = (id, f) => { if ($(id)) $(id).onclick = f; };
  on('#ghide', e => { M.hide = e.target.checked; renderGame(); }); on('#gface', e => { OPT.face = e.target.checked ? 1 : 0; store.set('opt', OPT); renderGame(); }); on('#gpeek', e => { M.peek = e.target.checked; renderGame(); });
  on('#gundo', () => { dlg.close(); undo(); }); on('#gexit', () => { dlg.close(); show('play'); });
  on('#gresign', () => confirmDlg('投了しますか？', () => { if (!G || G.over) return; if (G.online?.role === 'child') return Online.send({ t: 'resign' }); resign(G.mode === 'cpu' || G.online ? 0 : M.req ? M.req.r.p : M.G.turn); }));
}
/* 決着のあと、対戦記録に残す（自分＝下側から見た結果。引き分けは残せない） */
function recThis() {
  if (M.recd || !G.over || G.over.winner === 2) return; const X = M.G, me = G.online ? G.online.me : 0, k = p => X.P[p].k, r = { id: 'r' + Date.now() + Math.random().toString(36).slice(2, 6), t: Date.now(), date: today(), deckId: k(me), deckName: X.db[k(me)].n, opp: X.db[k(1 - me)].n, first: X.first === me, win: G.over.winner === me, name: X.names[1 - me], memo: `おとるーむ・${X.round}ターン`, env: '' };
  RECS.push(r); saveRecs(); recPut(r); M.recd = true; renderGame(); toast('対戦記録に残しました');
}
function zoneDlg(z) { const [k, p] = z.split(','), X = M.G, L = (k === 'ene' ? X.P[p].ene : X.trash).slice().sort(handOrd(X)); openDlg(`<h3>${k === 'ene' ? esc(X.names[p]) + 'のエネルギー' : '捨て札'}（${L.length}枚）</h3><div class="zgrid">${L.map(c => cardH(X.db, c, { attr: `data-gi="${esc(c.id)}"` })).join('') || 'まだありません。'}</div><button value="x" class="pri">閉じる</button>`); }
const infoDlg = id => { const e = M.G?.db[id]; if (card(id) || e) cardDlg(card(id) || { id, e, name: e.n, no: noStr(e) }); };
const GACT = {
  menu: menuDlg, log: logDlg, undo, rec: recThis, clr() { clearSel(); renderGame(); }, board() { M.board = true; renderGame(); }, pick() { M.board = false; renderGame(); },
  pkok() { answer({ u: [...M.sel] }); }, auto() { const r = M.req?.r; if (r) answer(Cpu.pick(M.G, r, 1)); }, use() { answer(M.at === 'k' ? { a: 'kishi' } : { a: 'use', s: M.at }); }, kishi() { M.at = 'k'; renderGame(); }, end() { answer({ a: 'end' }); },
  seeboard() { M.hideWin = true; renderGame(); }, seewin() { M.hideWin = false; renderGame(); }, swok() { if (!M.req) return; M.curtain = false; M.holder = M.req.r.p; renderGame(); },
  exit() { const fin = G.over || G.online?.ended; if (G.online && fin) Online.leave(); if (fin) { M.id++; M.G = G = null; } show('play'); },
  again() { const f = M.cfg.from; if (f && !startFrom(f.sel, M.cfg.mode, f.nm)) renderGame(); },
};
$('#game').addEventListener('click', e => {
  const q = s => e.target.closest(s), g = q('[data-g]'), h = q('[data-h]'), pk = q('[data-pk]'), ch = q('[data-ch]'), ro = q('[data-role]'), gi = q('[data-gi]'), s = q('[data-s]'), k = q('[data-k]'), z = q('[data-z]'); if (!M.G) return; const r = reqNow();
  if (g) return GACT[g.dataset.g]?.(g); if (ch && r) return answer({ v: r.opts[+ch.dataset.ch].v }); if (ro) return answer({ a: ro.dataset.role, u: [...M.sel] });
  if (h || pk) {
    const u = +(h ? h.dataset.h : pk.dataset.pk); if (!r || (h && r.act === 'choice') || (h && r.act === 'pick' && (r.from !== 'hand' || !r.us.includes(u)))) { const c = h && M.G.P[viewer()].hand.find(c => c.u === u); return c && infoDlg(c.id); }
    const max = r.act === 'main' ? 6 : r.n; M.at = null; if (M.sel.has(u)) M.sel.delete(u); else { if (max === 1) M.sel.clear(); if (M.sel.size >= max) return toast(`選べるのは${max}枚までです`); M.sel.add(u); } return renderGame();
  }
  if (gi) return infoDlg(gi.dataset.gi);
  if (s || k) { const [p, u] = s ? s.dataset.s.split(',').map(Number) : [+k.dataset.k, 'k']; if (r && r.act === 'main' && r.p === p) { M.sel.clear(); M.at = M.at === u ? null : u; return renderGame(); } return infoDlg(k ? M.G.P[p].k : M.G.find(p, 'stage', u)?.id); }
  if (z) zoneDlg(z.dataset.z);
});
$('#dlg').addEventListener('click', e => { const g = e.target.closest('[data-gi]'); if (g) { e.preventDefault(); infoDlg(g.dataset.gi); } });
