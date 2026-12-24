/* ほろるーむ — play.js：対戦の準備と対戦画面
 * 試合の状態は「種（seed）＋選んだ答えの並び」で持つ（engine.js）。一手戻す・途中から再開・プレイ学習は、これを入れ直して再現する
 *   M … この端末で動いている試合。G … 共用ファイル（ログなど）が見る形（base.js）
 * オンライン対戦の子は、親から届いた盤面を表示するだけ（online.js） */
/* プレイ履歴（16g-playhist.js）に出す値 */
const PLH_UNIT = { name: '残りハート', label: '残りハートの枚数' };
const playInfo = () => M.G && { lv: M.cfg && G.mode === 'cpu' ? (M.cfg.lv === '0' ? 'よわい' : 'ふつう') : '', names: M.G.names, decks: G.online ? [0, 1].map(k => (k === G.online.me ? Online.deckName() : '')) : M.cfg.dn, score: M.G.P.map(p => p.hearts.length), round: M.G.round ? `${M.G.round}ラウンド` : '', first: M.first0, why: M.G.reason };
/* 共通の対戦画面（card/d-play.js）に渡す、このゲームだけの値：手番の呼び名・CPUの考える間・演出の間・まとめて選ぶ場面・上の帯と真ん中の表示 */
const PL = {
  turn: 'ラウンド', slow: ['main', 'battle'], fast: 200, ev: { result: 900, note: 450, place: 350, waza: 550, hit: 550, down: 250, destroy: 350, turn: 250 },
  more: r => multiR(r), skip: () => planNext(),
  sub: X => (X.bl >= 0 ? `第${X.bl + 1}ラインのバトル` : X.phase),
  mid: X => LN.map(l => `<div class="${X.bl === l ? 'on' : ''}">${X.bl === l ? 'バトル' : `第${l + 1}ライン`}</div>`).join(''),
};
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
/* 出せる場所が多い時（ダブルオーバービートなど）：先にラインを選び、そのラインでの出し方（3通りまで）を選ぶ。盤面が隠れないようにするため */
const spotNow = r => (M.spot && M.spot.r === r && M.spot.sel === M.sel ? M.spot.l : null);
const setSpot = l => { M.spot = l == null ? null : { r: M.req?.r, sel: M.sel, l }; renderGame(); };
const lineBtns = (r, L) => {
  const at = spotNow(r), ix = o => r.opts.indexOf(o);
  if (at != null) return L.filter(o => o.l === at).map(o => `<button data-o="${ix(o)}">${o.mode === 'dbl' ? `第${o.l2 + 1}と重ねてダブル` : o.mode === 'new' ? '新しく出す' : 'オーバービート'}<small>エナ${o.pay}</small></button>`).join('') + '<button data-g="spot">← ライン</button>';
  return [...new Set(L.map(o => o.l))].sort().map(l => { const q = L.filter(o => o.l === l); return `<button class="lnb" ${q.length > 1 ? `data-g="spot" data-n="${l}"` : `data-o="${ix(q[0])}"`}>第${l + 1}<small>${q.length > 1 ? `${q.length}通り` : `${q[0].mode === 'dbl' ? 'ダブル・' : ''}エナ${q[0].pay}`}</small></button>`; }).join('');
};
Object.assign(GACT, { spot: b => setSpot(b.dataset.n == null ? null : +b.dataset.n), desel() { M.sel = null; renderGame(); } });
/* 操作の欄 */
function actH() {
  const X = M.G, r = M.req?.r;
  if (G.online?.ended) return `<div class="q">${esc(G.online.ended)}</div><div class="btns"><button class="hot" data-g="exit">ホームへ戻る</button></div>`;
  if (G.over) return `<div class="q">${esc(X.names[G.over.winner])}の勝ち（${esc(X.reason)}）</div><div class="btns"><button class="hot" data-g="seewin">結果を見る</button><button data-g="exit">ホームへ戻る</button></div>`;
  if (!r || M.curtain) return `${recentH()}<div class="q opq"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>${G.online && Online.waitingPeer() ? `${esc(X.names[1 - G.online.me])} が考えています` : X.round ? `ラウンド${X.round}・${esc(X.phase)}` : 'じゅんび中'}</div>`;
  if (bigPick()) return `${recentH()}<div class="q">${esc(r.text)}</div><div class="btns"><button class="hot" data-g="pick">選択に戻る</button></div>`;
  const so = selOpts(), btn = r.opts.filter(o => ['no', 'yes', 'bot', 're', 'draw', 'last'].includes(o.k) || (o.k === 'play' && r.act === 'trigger')), pick = r.opts.filter(o => o.k === 'ena' || o.k === 'card');
  const sc = M.sel && (r.opts.find(o => okey(o) === M.sel)?.c || X.P[r.p].hand.find(c => 'h' + c.u === M.sel)), sd = sc && X.d(sc);
  const pl = so.filter(o => o.k === 'play'), few = pl.length > 1 || (pl.length && spotNow(r) != null), at = spotNow(r);
  const tip = { main: '光ったラインへスワイプ（タップでもOK）', charge: 'エナゾーンへスワイプ（1ラウンドに1枚だけ）' }[r.act];
  const did = (o, i) => `<button data-o="${r.opts.indexOf(o)}" class="${['main', 'battle'].includes(r.act) && o.k === 'no' ? 'endm' : i === 0 && o.k !== 'no' ? 'hot' : ''}">${esc(o.k === 'sk' ? `${o.as === 'W' ? 'ワザを使う' : 'ブーストする'}（エナ${o.pay}・+${o.add}）` : ['hand', 'ena', 'card'].includes(o.k) ? 'これにする' : o.label.replace(/^第(\d)ラインの.+にオーバービート/, '第$1ラインにオーバービート'))}</button>`;
  const others = pick.filter(o => !(r.show || []).includes(o.c)).sort((a, b) => cardOrd(X.d(a.c), X.d(b.c)));
  return `${sd ? '' : recentH()}<div class="q">${G.mode === 'cpu' || G.online ? '' : esc(X.names[r.p]) + '：'}${few ? (at != null ? `第${at + 1}ラインへの出し方を選んでください` : 'どのラインに出しますか？（盤面をタップでもOK）') : esc(r.text)}</div>
${(r.show || []).length || pick.length ? `<div class="picks" style="--n:${(r.show || []).length + others.length}">${(r.show || []).map(c => { const o = pick.find(o => o.c === c); return cardH(X.d(c), { cls: o && okey(o) === M.sel ? 'sel' : '', attr: o ? `data-pk="${okey(o)}"` : `data-gi="${esc(c.id)}"` }); }).join('')}${others.map(o => cardH(X.d(o.c), { cls: okey(o) === M.sel ? 'sel' : '', attr: `data-pk="${okey(o)}" title="${esc(o.label)}"` })).join('')}</div>` : ''}
${sd ? `<div class="sdt"><b>${esc(sd.n)}</b>　${esc((gameCard(sd.id)?.text || '効果なし').replace(/\n/g, '　'))}</div>` : tip ? `<div class="sdt mute tip">${tip}</div>` : ''}
<div class="btns">${few ? lineBtns(r, pl) : so.map(did).join('')}${few && at == null ? '<button data-g="desel">やめる</button>' : ''}${sd ? `<button data-gi="${esc(sd.id)}">ⓘ 詳細</button>` : ''}${(so.length && r.act === 'main' ? [] : btn).map((o, i) => did(o, so.length ? 1 : i)).join('')}</div>`;
}
function zoneDlg(z) {
  const [p, k] = z.split(','), X = M.G, P = X.P[p], w = +k[1], by = (a, b) => cardOrd(X.d(a), X.d(b)), L = k[0] === 'w' ? P.zone[w].slice().sort((a, b) => by(a.c, b.c)).map(q => [q.c, `${q.as === 'W' ? 'ワザ' : 'ブースト'} +${X.zpow(+p, w, q)}`]) : k === 'ena' ? P.ena.slice().sort((a, b) => by(a.c, b.c)).map(e => [e.c, e.used ? '使用済み' : '未使用']) : P.grave.slice().sort(by).map(c => [c, '']);
  openDlg(`<h3>${esc(X.names[p])}の${k[0] === 'w' ? `第${w + 1}ラインのワザゾーン` : k === 'ena' ? 'エナ' : '墓地'}（${L.length}枚）</h3><div class="zgrid">${L.map(([c, t]) => `<div>${cardH(X.d(c), { attr: `data-gi="${esc(c.id)}"` })}<span class="mute fs13">${t}</span></div>`).join('') || 'まだありません。'}</div><button value="x" class="pri">閉じる</button>`);
}
const gameCard = id => { const e = M.G?.db[id]; return card(id) || (e && e.id === id ? { ...e, no: noOf(id), name: e.n, rar: '', set: [], grade: '', aff: raceN(e.r), sum: true, text: descFx(e).map(x => '・' + x).join('\n') } : null); };
function tapLine(p, l) {
  const r = M.req?.r, X = M.G;
  if (r && !M.curtain && !M.board) {
    const o = r.opts.find(o => o.k === 'line' && o.p === p && o.l === l); if (o) return answer(o);
    const s = r.p === p ? selOpts().filter(o => o.k === 'play' && o.l === l) : []; if (s.length === 1) return answer(s[0]); if (s.length) return setSpot(l); // 出し方が2つ以上あれば、下の欄で選ぶ
  }
  const st = X.P[p].line[l]; if (!st) return; const k = gameCard(X.top(p, l).id);
  openDlg(`${k ? cardInfo(k) : ''}<p class="m0">いまのパワー <b>${X.pw(p, l)}</b>・コスト <b>${X.cost(p, l)}</b>・${st.down ? 'ダウンしている' : 'ダウンしていない'}</p>${st.cs.length > 1 ? `<b>下に重なっているカード</b><div class="zgrid">${st.cs.slice(0, -1).reverse().map(c => `<div>${cardH(X.d(c), { attr: `data-gi="${esc(c.id)}"` })}</div>`).join('')}</div>` : ''}<button value="x" class="pri">閉じる</button>`);
}
/* 選んでいる手札をエナゾーンに置く（スワイプで離した時・選んでからエナゾーンをタップした時） */
function toEna(z) {
  if (M.board) return false;
  const r = M.req?.r; if (!r || M.curtain || r.act !== 'charge' || z.dataset.zi !== r.p + ',ena') return false;
  const o = selOpts().find(o => o.k === 'hand'); if (o) answer(o); return !!o;
}
$('#game').addEventListener('click', e => {
  if (dragged) { dragged = false; return; }
  const q = s => e.target.closest(s), g = q('[data-g]'), h = q('[data-h]'), pk = q('[data-pk]'), gi = q('[data-gi]'), o = q('[data-o]'), l = q('[data-l]'), zi = q('[data-zi]');
  if (!M.G) return;
  if (g) return GACT[g.dataset.g]?.(g);
  if (o && M.req) return answer(M.req.r.opts[+o.dataset.o]);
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
