/* カードゲームの共通部分 — c-play.js：対戦モード・準備の画面の同じ部分・決着・一手戻す・ログ */
const MODES = {
  cpu: { label: ['あなた', 'CPU'], names: ['あなた', 'CPU'] },
  hot: { label: ['P1', 'P2'], names: ['P1', 'P2'] },
  gaunt: { label: ['あなた', 'CPU'], names: ['あなた', 'CPU'] }, // 勝ち抜きバトル（16j-gaunt.js）。準備の画面だけで使い、試合は cpu
  duo: { label: ['P1', 'P2'], names: ['P1', 'P2'] },
  online: { label: ['あなた', '相手'], names: ['あなた', '相手'] },
};
const RANDOM = '__random', modeNow = () => document.querySelector('[name=mode]:checked')?.value || 'cpu';
const myName0 = () => ((ME && (ME.display_name || ME.login_id)) || 'あなた').slice(0, 12);
/* 対戦の準備で選んだこと。sp … 演出の時間にかける数（バーは shared/16l-nofx.js の SPD）／ face … 2人対面で上下逆に出す */
const OPT = Object.assign({ sp: '1', face: 0 }, store.get('opt', {}));
if (OPT.sp === '.4') { OPT.sp = '.5'; store.set('opt', OPT); } // 前の「はやい」は「2.0倍」に
if (OPT.sp === '0') { OPT.sp = '1'; NOFX.set(true); store.set('opt', OPT); } // 前の「演出なし」を引きつぐ
const wait = ms => new Promise(r => setTimeout(r, ms * +OPT.sp));
const newSeed = () => (Math.random() * 2 ** 32) >>> 0;
/* 対戦の準備：名前の欄（k 0・1）と、途中の試合に戻るボタン */
function drawName(k) {
  const m = modeNow(), n = $('#sn' + k); n.placeholder = k === 0 && ['cpu', 'gaunt', 'online'].includes(m) ? myName0() : MODES[m].names[k];
  if (document.activeElement !== n) n.value = store.get('vbsim.pnames', ['', ''])[k] || '';
}
const drawResume = () => ($('#resume').innerHTML = G && !G.over && !G.online?.ended ? '<button data-view="game">対戦中の試合に戻る</button>' : store.get('game', null) ? '<button id="regame">途中の試合を再開</button>' : '');
document.querySelectorAll('[name=mode]').forEach(r => r.addEventListener('change', () => renderSetup()));
$('#resume').addEventListener('click', e => { if (e.target.id !== 'regame') return; const s = store.get('game', null); if (s) { startGame(s.cfg, s.log); show('game'); } });

/* ========== 試合を動かす ========== */
const M = { id: 0, G: null };
const keepGame = () => { if (!G?.online && !G?.tut) store.set('game', M.G.winner === null ? { cfg: M.cfg, log: M.log } : null); };
const canUndo = () => !!M.G && !G.tut && (G.online ? Online.canUndo() : M.log.some(x => x[1])); // 記録の2つ目：0＝CPU、1＝人の手、2＝その手の続き（支払いなど。戻す時は、もとの手ごと戻す）／3つ目：オンライン対戦で、だれの手か
function undo() {
  if (G.online) return Online.undo();
  let i = M.log.length - 1; while (i >= 0 && M.log[i][1] !== 1) i--; if (i < 0) return toast('これより前には戻れません');
  const { peek, hide } = M; startGame(M.cfg, M.log.slice(0, i)); Object.assign(M, { peek, hide });
}
/* 決着・投了 */
function finish() {
  G.over = { winner: M.G.winner }; M.req = null; M.hideWin = false; if (!G.online && !G.tut) { store.set('game', null); if (typeof learnSend === 'function') learnSend(); }
  if (!G.tut) playTick(); renderGame(); Online.sendState();
}
function resign(p) { const X = M.G; M.id++; X.winner = 1 - p; X.reason = `${X.names[p]}が投了した`; X.phase = '決着'; if (PL.say) PL.say(X, X.reason); else X.say(X.reason); finish(); }
/* 対戦記録に1件残す（中身は各ゲームの recThis） */
function keepRec(r) { RECS.push({ id: 'r' + Date.now() + Math.random().toString(36).slice(2, 6), t: Date.now(), date: today(), ...r }); saveRecs(); recPut(RECS.at(-1)); M.recd = true; renderGame(); toast('対戦記録に残しました'); }
const NOGAME = '<div class="wrap"><p>試合がありません。</p><button data-view="play">ホームへ戻る</button></div>';
/* 場所の中のカードの一覧。L0 … 置いた順 ／ put … 置いた順の呼び方 ／ d(x) … カードの情報 ／ by … ふだんの並べ方 ／ cell(x) … 1枚のHTML ／ again … 並べ方を変えた時に開き直す
 * ログ・墓地・捨て札（落とした順のある場所）は、種類順と名前順では同じカードを1枚にまとめて「×枚数」を付ける（バボカの 14-render.js と同じ） */
function zoneList(title, L0, put, { d, by, cell, again }) {
  const ORD = [['kind', '種類順'], ['name', '名前順'], ['new', put]], o = zoneOrd(ORD), many = L0.length > 1;
  const L = o === 'new' ? L0.slice().reverse() : L0.slice().sort((a, b) => (o === 'name' ? d(a).n.localeCompare(d(b).n, 'ja') : 0) || by(a, b));
  const N = new Map(), sum = o !== 'new' && put === '落とした順'; for (const x of L) { const h = cell(x); N.set(sum ? h : N.size, sum ? [h, (N.get(h)?.[1] || 0) + 1] : [h, 1]); }
  const C = [...N.values()], kinds = C.length < L.length ? `・${C.length}種類` : '';
  openDlg(`<h3>${title}（${L.length}枚${kinds}）</h3>${many ? zoneOrdH(ORD) : ''}${many && o === 'new' ? '<p class="mute m0 fs13">左上が新しい順</p>' : ''}<div class="zgrid">${C.map(([h, n]) => (n > 1 ? `<div class="zc">${h}<b class="zx" aria-label="${n}枚">×${n}</b></div>` : h)).join('') || 'まだありません。'}</div><button value="x" class="pri">閉じる</button>`);
  if (many) zoneOrdOn(again);
}
/* 下側に見せるプレイヤー。1台で2人分を動かす時は、いま操作する人の盤面が下に来る */
const viewer = () => (G.online ? G.online.me : G.mode === 'cpu' ? 0 : M.curtain || !M.req ? M.holder : M.req.r.p);
const logH = n => M.G.log.slice(-n).map(x => `<div class="p${x.p}${/^― /.test(x.t) ? ' rd' : ''}">${logTx(x)}</div>`).join('');
addEventListener('resize', () => view === 'game' && fitHand());
/* CPUの強さは選べない（いらないと言われた）。いつも先読み（c-look.js）で考える。先読みを入れていないビルドだけ、ふだんの考え方 */
const hasLook = typeof lookPick === 'function', LV_TOP = hasLook ? '2' : '1'; // LV_TOP … プレイ学習に残す、考え方の印
const lvOf = (mode, gt) => (typeof CPULV === 'object' && CPULV.of(mode, gt)) || LV_TOP; // その試合のCPUの強さ（'n'＝普通。16t-cpulv.js）
/* CPUの答え。考えている間も、手の間（ms）だけは待つ */
async function cpuAnswer(cfg, r, ms, live) {
  const low = cfg.lv === 'n', K = Cpu.look; // 普通：木の先読みは試す回数を減らし（look.low）、ほかのゲームは先読みなし
  if (!hasLook || (low && !K.low)) { await wait(ms); return live() ? Cpu.pick(M.G, r, 1) : 0; }
  const w = wait(ms), a = await (K.tree ? treePick(M.G, r, K.ms || LOOK_MS, live, low ? K.low : K.tn) : lookPick(cfg, M.G, M.log.map(x => x[0]), r, LOOK_MS, live)).catch(e => { console.error(e); ERRLOG.push(String(e?.message || e)); return Cpu.pick(M.G, r, 1); }); await w; return a;
}
/* 直近のできごと。「戻る」は、ほかのボタンと離して、いつもこの右下に出す（押しまちがいを防ぐ） */
const recentH = () => { const L = M.G.log.slice(-40), un = (M.req || G.online) && !M.curtain && canUndo() ? '<button type="button" data-g="undo" class="undo">↶ 戻る</button>' : ''; return L.length || un ? `<div class="rcw">${recentBox(L.map(x => `<div>${esc(x.t)}</div>`).join(''), 1)}${un}</div>` : ''; };
/* 対戦中のログ（右上の「ログ」）。開いたまま試合が進んだら、中身も新しくする */
function logFill(end) {
  const l = $('#hlogv'); if (!l || !M.G) return;
  const low = end || l.scrollHeight - l.scrollTop - l.clientHeight < 40;
  l.innerHTML = logH(400) || '<div>まだありません</div>'; if (low) l.scrollTop = l.scrollHeight;
}
$('#dlg').addEventListener('click', e => { const g = e.target.closest('[data-gi]'); if (g) { e.preventDefault(); infoDlg(g.dataset.gi); } });
/* 盤面・手札・選ぶ画面のカードを長押しすると詳細を出す（どの場面でも。動かしたらやめる） */
{
  const root = $('#game'); let t = 0, x = 0, y = 0, held = 0;
  const off = () => { clearTimeout(t); t = 0; };
  root.addEventListener('pointerdown', e => {
    off(); held = 0; const c = e.target.closest('[data-cid]'), id = c?.dataset.cid; if (!id || id === '?' || !M.G) return; [x, y] = [e.clientX, e.clientY];
    t = setTimeout(() => { t = 0; if (view !== 'game' || !M.G || dlg.open) return; dispatchEvent(new PointerEvent('pointercancel')); held = Date.now(); infoDlg(id); }, 450); // pointercancel：スワイプの途中だったらやめる
  });
  addEventListener('pointermove', e => { if (t && Math.hypot(e.clientX - x, e.clientY - y) > 10) off(); });
  addEventListener('pointerup', () => { off(); if (held) held = Date.now(); }); addEventListener('pointercancel', off);
  root.addEventListener('click', e => { if (held && Date.now() - held < 600) { e.stopImmediatePropagation(); e.preventDefault(); } held = 0; }, true); // 指を離した時のタップは無視する
  root.addEventListener('contextmenu', e => { if (e.target.closest('[data-cid]')) e.preventDefault(); }); // 端末のメニュー（画像の保存など）を出さない
}

/* ========== 画面切り替え・ログ・メニュー ========== */
/* 2人対面：操作する人が変わる時の「画面切り替え」 */
function switchH() {
  if (!M.curtain || !M.req || G.over) return '';
  const p = M.req.r.p, [n, o] = [p, 1 - p].map(k => esc(M.G.names[k]));
  return `<div class="winov" role="dialog" aria-label="画面切り替え"><div class="wincard"${p === 1 && OPT.face ? ' style="rotate:180deg"' : ''}><span class="wt">画面切り替え</span><b>${n} の番です</b><span class="sw">${o} は画面を見ないでね。<br>${n} が OK を押すと、手札が表示されます。</span><div class="btns"><button class="hot" data-g="swok">OK</button></div></div></div>`;
}
function logDlg() { FLIPNEXT = isDuo() && !!OPT.face && viewer() === 1; openDlg('<h3>対戦ログ</h3><div class="hlog hlb hlv" id="hlogv"></div><button value="x" class="pri">閉じる</button>'); logFill(true); }
function menuDlg() {
  openDlg(`<h3>メニュー</h3>${G.mode === 'hot' ? `<label class="ckl"><input type="checkbox" id="ghide"${M.hide ? ' checked' : ''}>操作していない側の手札を隠す</label>` : G.mode === 'cpu' ? `<label class="ckl"><input type="checkbox" id="gpeek"${M.peek ? ' checked' : ''}>CPUの手札を見る</label>` : isDuo() ? `<label class="ckl"><input type="checkbox" id="gface"${OPT.face ? ' checked' : ''}>向かい合って座る（P2の番は画面を上下逆にする）</label>` : ''}${PL.menu?.() || ''}${menuMid()}
${Snd.checks()}<div class="row mrow"><button value="x" class="pri">閉じる</button>${canUndo() ? '<button type="button" id="gundo">↶ 一手戻る</button>' : ''}<button type="button" id="gexit">${matchOn() ? '一時中断' : 'ホームへ戻る'}</button>${canUndo() ? '' : redoH()}</div><div class="row mrow">${canUndo() ? redoH() : ''}${matchOn() ? '<button type="button" id="gquit">対戦終了</button>' : ''}${G.over || G.online?.ended || G.tut ? '' : '<button type="button" class="ng" id="gresign">投了</button>'}</div>`);
  const l = $('#glog'), on = (id, f) => { if ($(id)) $(id).onclick = f; }; if (l) l.scrollTop = l.scrollHeight;
  on('#ghide', e => { M.hide = e.target.checked; renderGame(); }); on('#gface', e => { OPT.face = e.target.checked ? 1 : 0; store.set('opt', OPT); renderGame(); }); on('#gpeek', e => { M.peek = e.target.checked; renderGame(); });
  on('#gundo', () => { dlg.close(); undo(); }); on('#gexit', () => { dlg.close(); show('play'); if (G?.tut) { M.id++; M.G = G = null; } });
  on('#gredo', () => redoDlg(() => { const { peek, hide, cfg } = M; startGame({ ...cfg, ...(cfg.gid && { gid: newGid() }), seed: newSeed(), ...(typeof firstCfg === 'function' && firstCfg()) }); Object.assign(M, { peek, hide }); playStart(cfg.mode); }));
  on('#gquit', () => quitDlg(() => { if (G.online) Online.leave(true); else store.set('game', null); M.id++; M.req = null; M.G = G = null; }));
  on('#gresign', () => confirmDlg('投了しますか？', () => { if (!G || G.over) return; if (G.online?.role === 'child') return Online.send({ t: 'resign' }); resign(G.mode === 'cpu' || G.online ? 0 : M.req ? M.req.r.p : M.G.turn); }));
}
/* 対戦画面のボタン（data-g）。ゲームごとのものは play.js・d-play.js で足す */
const GACT = {
  menu: () => menuDlg(), log: () => logDlg(), undo, rec: () => recThis(),
  board() { M.board = true; renderGame(); }, pick() { M.board = false; renderGame(); },
  seeboard() { M.hideWin = true; renderGame(); }, seewin() { M.hideWin = false; renderGame(); },
  swok() { if (!M.req) return; M.curtain = false; M.holder = M.req.r.p; renderGame(); },
  exit() { const fin = G.over || G.online?.ended || G.tut; if (G.online && fin) Online.leave(); if (fin) { M.id++; M.G = G = null; } show('play'); },
};
/* 対戦画面の上の帯。手番の呼び名 PL.turn と、真ん中の文 PL.sub は各ゲームの play.js */
const sbH = (up, bot) => {
  const X = M.G, now = p => (X.turn === p && X.round && !G.over ? 'now' : ''), pn = p => `${X.round ? `<i class="fst">${X.first === p ? '先' : '後'}</i>` : ''}${esc(X.names[p])}`;
  return `<div class="sb"><button class="menu" data-g="menu" aria-label="メニュー">≡</button><div class="pn ${now(up)}">${pn(up)}</div><div class="mid"><b>${X.round ? `${PL.turn}${X.round}` : '準備'}</b>${G.over ? '試合終了' : esc(PL.sub(X))}</div><div class="pn r ${now(bot)}">${pn(bot)}</div><button class="lgb" data-g="log">ログ</button></div>`;
};
/* 相手が抜けた・時間切れなどで終わった時の表示 */
const endedH = () => `<div class="winov" role="dialog" aria-label="対戦終了"><div class="wincard"><span class="wt">対戦終了</span><b>${esc(G.online.ended)}</b><div class="btns"><button class="hot" data-g="exit">ホームへ戻る</button><button data-g="seeboard">盤面を見る</button></div></div></div>`;
