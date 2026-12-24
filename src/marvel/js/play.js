/* まべるーむ — play.js：対戦の準備と対戦画面
 * 試合の状態は「種（seed）＋選んだ答えの並び」で持つ（engine.js）。一手戻す・途中から再開・プレイ学習は、これを入れ直して再現する
 *   M … この端末で動いている試合。G … 共用ファイル（ログなど）が見る形（base.js）
 * オンライン対戦の子は、親から届いた盤面を表示するだけ（online.js） */
/* プレイ履歴（16g-playhist.js）に出す値 */
const PLH_UNIT = { name: 'ラッシュポイント', label: 'ラッシュポイントの枚数' };
const playInfo = () => M.G && { lv: M.cfg && G.mode === 'cpu' ? (M.cfg.lv === '0' ? 'よわい' : 'ふつう') : '', names: M.G.names, decks: G.online ? [0, 1].map(k => (k === G.online.me ? Online.deckName() : '')) : M.cfg.dn, score: M.G.P.map(p => p.tl), round: M.G.round ? `${M.G.round}ターン` : '', first: M.first0, why: M.G.reason };
/* 共通の対戦画面（card/d-play.js）に渡す、このゲームだけの値。menu … 対戦のメニューに足すもの */
const PL = {
  turn: 'ターン', slow: ['main', 'act', 'counter'], fast: 160, ev: { note: 450, place: 350, atk: 450, destroy: 350 },
  sub: X => (X.bt ? '攻撃' : X.phase), mid: X => PHN.map(n => `<div class="${X.phase === n ? 'on' : ''}">${n}</div>`).join(''),
  menu: () => `<label class="ckl jpk"><input type="checkbox" id="gjp"${JP ? ' checked' : ''}><span><b>日本語訳</b><small class="mute">カードの文を日本語で表示する</small></span></label>`,
};
/* 選んでいる物の印：手札＝h、リトリートなどのカード＝c、場のカード＝a */
const okey = o => (['play', 'dep', 'hand'].includes(o.k) ? 'h' + o.u : o.k === 'card' ? 'c' + o.u : ['atk', 'mv', 'sw'].includes(o.k) ? 'a' + o.l : '');
/* いま選べる行き先。攻撃できるキャラが1枚だけなら、選ばなくても相手が光る */
function SO() { const L = selOpts(); if (L.length || !M.req || M.curtain || M.req.r.act !== 'act') return L; const A = M.req.r.opts.filter(o => o.k === 'atk'); return new Set(A.map(o => o.l)).size === 1 ? A : []; }
/* 起動の効果を使う選択肢 */
const skOpts = r => (r ? r.opts.filter(o => o.k === 'skill') : []);
function handH(p, open) {
  const X = M.G, r = M.curtain ? null : M.req?.r, H = X.P[p].hand, can = new Set(r && r.p === p ? r.opts.filter(o => o.u && (['hand', 'play', 'dep'].includes(o.k) || (o.k === 'skill' && H.some(h => h.u === o.u)))).map(o => o.u) : []), paid = new Set(r?.sel || []), sk = new Set(r?.p === p && r.act === 'main' ? skOpts(r).map(o => o.u) : []);
  if (!open) return H.map(() => '<div class="hbk"></div>').join('');
  return H.slice().sort((a, b) => cardOrd(X.d(a), X.d(b))).map(c => cardH(X.d(c), { cls: `${M.sel === 'h' + c.u || paid.has(c.u) ? 'sel' : ''} ${sk.has(c.u) ? 'sk' : ''} ${(can.size || r?.act === 'counter') && r.p === p && !can.has(c.u) && !paid.has(c.u) ? 'no' : ''}`, attr: `data-h="${c.u}"` })).join('');
}
/* リトリートなどからカードを選ぶ場面は、盤面の上に大きく出す */
const bigPick = () => { const r = M.curtain || G.over || G.online?.ended ? null : M.req?.r; return r && r.opts.some(o => o.k === 'card') ? r : null; };
const txLine = c => esc(textOf(c) || '効果なし').replace(/\n/g, '　');
function pickH() {
  const r = bigPick(); if (!r || M.board) return '';
  const X = M.G, can = r.opts.filter(o => o.k === 'card'), s0 = selOpts()[0], sd = s0?.c && X.d(s0.c);
  const L = can.slice().sort((a, b) => cardOrd(X.d(a.c), X.d(b.c))).map(o => `<div>${cardH(X.d(o.c), { cls: okey(o) === M.sel ? 'sel' : '', attr: `data-pk="${okey(o)}"` })}<span>${esc(charName(X.d(o.c).n))}</span></div>`);
  return `<div class="winov pkov" role="dialog" aria-label="カードを選ぶ"${isDuo() && OPT.face && r.p === 1 ? ' style="rotate:180deg"' : ''}><div class="pkcard">${clockHTML()}<h3>${G.mode === 'cpu' || G.online ? '' : esc(X.names[r.p]) + '：'}${esc(r.text)}</h3>
<div class="pkgrid">${L.join('')}</div><div class="pktx">${sd ? `<b>${esc(sd.n)}</b>　${txLine(gameCard(sd.id) || {})}` : '<span class="mute">カードをタップして選んでください</span>'}</div>
<div class="btns"><button class="hot" ${s0 ? `data-o="${r.opts.indexOf(s0)}"` : 'disabled'}>これにする</button><button ${sd ? `data-gi="${esc(sd.id)}"` : 'disabled'}>ⓘ 詳細</button>${r.opts.filter(o => o.k !== 'card').map(o => `<button data-o="${r.opts.indexOf(o)}">${esc(o.label)}</button>`).join('')}<button data-g="board">盤面を確認</button></div></div></div>`;
}
/* 押したらすぐ決まる場面（引き直すカード選び） */
const TAPNOW = ['mulligan'];
/* 操作の欄 */
function actH() {
  const X = M.G, r = M.req?.r;
  if (G.online?.ended) return `<div class="q">${esc(G.online.ended)}</div><div class="btns"><button class="hot" data-g="exit">ホームへ戻る</button></div>`;
  if (G.over) return `<div class="q">${esc(X.names[G.over.winner])}の勝ち（${esc(X.reason)}）</div><div class="btns"><button class="hot" data-g="seewin">結果を見る</button><button data-g="exit">ホームへ戻る</button></div>`;
  if (!r || M.curtain) return `${recentH()}<div class="q opq"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>${G.online && Online.waitingPeer() ? `${esc(X.names[1 - G.online.me])} が考えています` : X.round ? `ターン${X.round}・${esc(X.phase)}` : 'じゅんび中'}</div>`;
  if (bigPick()) return `${recentH()}<div class="q">${esc(r.text)}</div><div class="btns"><button class="hot" data-g="pick">選択に戻る</button></div>`;
  const so = SO(), at = M.sel?.[0] === 'a' && X.P[r.p].line[+M.sel.slice(1)], sc = M.sel && (at ? at.c : X.P[r.p].hand.find(c => 'h' + c.u === M.sel)), sd = sc && !(at && at.set) && X.d(sc);
  const free = ['main', 'act', 'counter', 'adj'].includes(r.act), acts = so.filter(o => o.k === 'dep' || (o.k === 'atk' && o.air) || (o.k === 'hand' && !TAPNOW.includes(r.act)));
  /* 起動の効果が2つ以上ある時は、ボタンを並べると手札がかくれるので、「起動」の印のカードを押してから出す */
  const sk0 = skOpts(r), many = !sc && r.act === 'main' && sk0.length > 1, seen = u => X.P[r.p].hand.some(c => c.u === u) || X.P[r.p].line.some(s => s && (s.c.u === u || s.un.some(c => c.u === u)));
  const sk = sk0.filter(o => (many ? !seen(o.c.u) : !sc || o.c.u === sc.u || at?.un?.some(u => u.u === o.c.u))), btns = r.opts.filter(o => ['yes', 'btn', 'slot', 'block'].includes(o.k)), end = r.opts.filter(o => o.k === 'no' || (o.k === 'man' && !sd));
  const tip = { main: sd && !at ? '光った場所へスワイプ（タップでもOK）' : at ? '光った場所へ移動できます' : '手札か、場のカードをタップ', act: so.length ? '光った相手をタップ（ウィークネス＝空いている場所）' : '攻撃するキャラをタップ', cost: '場のカードをタップ', mulligan: '引き直すカードをタップ', adj: at ? '光った場所と入れ替えます' : '動かすキャラをタップ', counter: '光っているカードか、下のボタンから' }[r.act];
  const lab = o => (o.k === 'hand' ? 'これにする' : o.k === 'skill' && sc && sk.length === 1 ? '起動の効果を使う' : o.label), did = (o, hot) => `<button data-o="${r.opts.indexOf(o)}" class="${o.k === 'no' && free ? 'endm' : hot ? 'hot' : ''}">${esc(lab(o))}</button>`;
  return `${recentH()}<div class="q">${G.mode === 'cpu' || G.online ? '' : esc(X.names[r.p]) + '：'}${esc(r.text)}</div>${many ? '<div class="skt"><i>起動</i>の印のカードをタップすると、効果を使えます</div>' : tip ? `<div class="tip">${tip}</div>` : ''}${sd ? `<div class="sdt"><b>${esc(sd.n)}</b> Lv${sd.cost}・${sd.pow}・R${sd.rg}　${txLine(gameCard(sd.id) || {})}</div>` : ''}
<div class="btns">${acts.map(o => did(o, 1)).join('')}${sk.map(o => did(o, 1)).join('')}${sd ? `<button data-gi="${esc(sd.id)}">ⓘ 詳細</button>` : ''}${btns.map((o, i) => did(o, o.k !== 'btn' && !i)).join('')}${end.map(o => did(o)).join('')}</div>`;
}
function zoneDlg(z) {
  const [p, k] = z.split(','), X = M.G, L = X.P[p][k].slice().sort((a, b) => cardOrd(X.d(a), X.d(b)));
  openDlg(`<h3>${esc(X.names[p])}の${k === 'grave' ? 'リトリート' : 'ヴォイド'}（${L.length}枚）</h3><div class="zgrid">${L.map(c => `<div>${cardH(X.d(c), { attr: `data-gi="${esc(c.id)}"` })}</div>`).join('') || 'まだありません。'}</div><button value="x" class="pri">閉じる</button>`);
}
const gameCard = id => { const e = M.G?.db[id]; return card(id) || (e && e.id === id ? { ...e, no: noOf(id), name: e.n, rar: '', set: [], grade: '', aff: '', tags: tagsOf(e), sum: !id.startsWith('TR-'), text: descFx(e).join('\n'), ja: descFx(e).join('\n') } : null); };
function tapLine(p, l) {
  const r = M.req?.r, X = M.G, st = X.P[p].line[l];
  if (r && !M.curtain && !M.board) {
    const me = r.p === p, so = SO(), L = r.opts.filter(o => ['line', 'slot', 'block'].includes(o.k) && o.p === p && o.l === l), o = L[0] || (me && so.find(o => (o.k === 'play' && o.l === l) || (['mv', 'sw'].includes(o.k) && o.l2 === l))) || (!me && so.find(o => o.k === 'atk' && o.l2 === l)); if (o) return answer(o);
    if (me && st && r.opts.some(o => (['atk', 'mv', 'sw'].includes(o.k) && o.l === l) || (o.k === 'skill' && (o.c.u === st.c.u || st.un.some(u => u.u === o.c.u))))) { M.sel = M.sel === 'a' + l ? null : 'a' + l; return renderGame(); }
  }
  if (!st) return; if (st.set) return p === viewer() && !(isDuo() && M.curtain) && st.c.id !== '?' ? infoDlg(st.c.id) : toast('裏向きのカードです'); const k = gameCard(st.c.id);
  openDlg(`${k ? cardInfo(k) : ''}<p class="m0">いま：レベル <b>${X.lv(p, l)}</b>・パワー <b>${X.pw(p, l)}</b>・レンジ <b>${X.rg(p, l)}</b>${Object.keys(KWN).filter(w => X.kw(p, l, w)).map(w => `・${KWN[w]}`).join('')}</p>${st.un.length ? `<b>付いているカード（${st.un.length}）</b><div class="zgrid">${st.un.map(c => `<div>${cardH(X.d(c), { attr: `data-gi="${esc(c.id)}"` })}</div>`).join('')}</div>` : ''}<button value="x" class="pri">閉じる</button>`);
}
$('#game').addEventListener('click', e => {
  if (dragged) { dragged = false; return; } if (!M.G) return;
  const q = s => e.target.closest(s), g = q('[data-g]'), h = q('[data-h]'), pk = q('[data-pk]'), gi = q('[data-gi]'), o = q('[data-o]'), l = q('[data-l]'), zi = q('[data-zi]');
  if (g) return GACT[g.dataset.g]?.(g); if (o && M.req) return answer(M.req.r.opts[+o.dataset.o]);
  if (h || pk) {
    if (h && M.req && !M.curtain && TAPNOW.includes(M.req.r.act)) { const x = M.req.r.opts.find(o => o.u === +h.dataset.h); return x ? answer(x) : undefined; }
    if (!M.req || (h && isDuo() && M.curtain)) { const c = h && M.G.P.flatMap(P => P.hand).find(c => c.u === +h.dataset.h); return c && infoDlg(c.id); }
    const k = h ? 'h' + h.dataset.h : pk.dataset.pk; M.sel = M.sel === k ? null : k; return renderGame();
  }
  if (gi) return infoDlg(gi.dataset.gi); if (l) return tapLine(...l.dataset.l.split(',').map(Number)); if (zi) zoneDlg(zi.dataset.zi);
});
$('#game').addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const t = e.target.closest('[role=button][data-zi],[role=button][data-l]'); if (t) { e.preventDefault(); t.click(); } });
/* ドラッグで出す・攻撃する・動かす */
$('#game').addEventListener('pointerdown', e => {
  dragged = false; if (!M.req || M.curtain) return; const v = M.req.r, sl = e.target.closest('[data-l]'), h = e.target.closest('.hh [data-h]') || (sl && +sl.dataset.l[0] === v.p && sl.querySelector('.cd')) || null; if (!h) return;
  const u = h.dataset.h ? 'h' + h.dataset.h : 'a' + sl.dataset.l.split(',')[1], x = e.clientX, y = e.clientY; let gh = null;
  const mv = e => {
    if (!gh) { if (Math.hypot(e.clientX - x, e.clientY - y) < 12 || !M.req || !M.req.r.opts.some(o => ['play', 'atk', 'mv', 'sw'].includes(o.k) && okey(o) === u)) return; M.sel = u; gh = h.cloneNode(true); gh.id = 'ghost'; renderGame(); document.body.append(gh); }
    gh.style.left = e.clientX + 'px'; gh.style.top = e.clientY + 'px'; e.preventDefault();
  };
  const up = e => {
    removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); if (!gh) return; gh.remove(); dragged = true; setTimeout(() => (dragged = false), 50);
    const l = e.type === 'pointerup' && document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-l].go'); if (l) tapLine(...l.dataset.l.split(',').map(Number));
  };
  addEventListener('pointermove', mv, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});
