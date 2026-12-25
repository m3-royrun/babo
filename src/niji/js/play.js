/* にじるーむ — play.js：対戦の準備と対戦画面
 * 試合の状態は「種（seed）＋選んだ答えの並び」で持つ（engine.js）。一手戻す・途中から再開・プレイ学習は、これを入れ直して再現する
 *   M … この端末で動いている試合。G … 共用ファイル（ログなど）が見る形（base.js）
 * オンライン対戦の子は、親から届いた盤面を表示するだけ（online.js） */
/* プレイ履歴（16g-playhist.js）のスコアの言葉。値は card/d-play.js の playInfo */
const PLH_UNIT = { name: 'にじエリア', label: 'にじエリアの枚数（少ないほうが有利）', low: true };
/* 共通の対戦画面（card/d-play.js）に渡す、このゲームだけの値：手番の呼び名・CPUの考える間・演出の間・上の帯と真ん中の表示 */
const PL = {
  score: p => p.niji.length, gc: e => ({ tags: tagsOf(e), sum: !e.id.startsWith('TR-') }), now: ['cost'],
  turn: 'ターン', slow: ['main', 'act', 'block'], fast: 160, ev: { note: 450, place: 350, waza: 550, reveal: 400, atk: 450, destroy: 350 },
  sub: X => (X.bt ? (X.bt.l2 === null ? 'カラーコール' : '攻撃') : X.phase),
  mid: X => PHN.map(n => `<div class="${X.phase === n ? 'on' : ''}">${n}</div>`).join(''),
  grab: (e, r) => { const sl = e.target.closest('[data-l]'), h = e.target.closest('[data-h]') || (sl && r.act === 'act' && +sl.dataset.l[0] === r.p && sl.querySelector('.cd')); return h && [h, h.dataset.h ? 'h' + h.dataset.h : 'a' + sl.dataset.l.split(',')[1]]; },
  drag: (o, r) => ['play', 'use', 'atk', 'call'].includes(o.k) || (o.k === 'hand' && r.act === 'set'), drop: at => { const z = at.closest('.ss.go,.cz.go'); return z && (toZone(z), true); },
  tap(q) { // カラーカード・相手のカラーライン
    const co = q('[data-col]'), cz = q('[data-call]'); if (co && M.req && !M.board) { const [p, i] = co.dataset.col.split(',').map(Number), x = M.req.r.opts.find(o => o.k === 'color' && o.p === p && o.i === i); if (x) return answer(x), true; }
    return cz && toZone(cz);
  },
  tapZone(z, q) { const s = q('.ss.go'); return s && toZone(s); }, // 空のステージなど、まだ何もない場所も押せる
};
/* 選んでいる物の印：手札・セット＝h、ログなどのカード＝c、場のライバー（アクション）＝a */
const okey = o => (['play', 'use', 'hand'].includes(o.k) ? 'h' + o.u : o.k === 'card' ? 'c' + o.u : o.k === 'atk' || o.k === 'call' ? 'a' + o.l : '');
function handH(p, open) {
  const X = M.G, r = M.curtain ? null : M.req?.r, can = new Set(r && r.p === p ? r.opts.filter(o => o.u && ['hand', 'play', 'use'].includes(o.k)).map(o => o.u) : []), paid = new Set(r?.sel || []);
  if (!open) return X.P[p].hand.map(() => '<div class="hbk"></div>').join('');
  return X.P[p].hand.slice().sort((a, b) => cardOrd(X.d(a), X.d(b))).map(c => cardH(X.d(c), { cls: `${M.sel === 'h' + c.u || paid.has(c.u) ? 'sel' : ''} ${(can.size || ['main', 'cost'].includes(r?.act)) && r.p === p && !can.has(c.u) && !paid.has(c.u) ? 'no' : ''}`, attr: `data-h="${c.u}"` })).join('');
}
/* デッキ・ログなどからカードを選ぶ場面は、盤面の上に大きく出す */
const bigPick = () => { const r = M.curtain || G.over || G.online?.ended ? null : M.req?.r; return r && ((r.show || []).length || r.opts.some(o => o.k === 'card')) ? r : null; };
function pickH() {
  const r = bigPick(); if (!r || M.board) return '';
  const X = M.G, can = r.opts.filter(o => o.k === 'card'), so = selOpts()[0], sd = so?.c && X.d(so.c), show = r.show || [];
  const it = (c, o) => `<div>${cardH(X.d(c), { cls: o ? (okey(o) === M.sel ? 'sel' : '') : can.length ? 'no' : '', attr: o ? `data-pk="${okey(o)}"` : `data-gi="${esc(c.id)}"` })}<span>${esc(X.d(c).n)}</span></div>`;
  const L = [...show.map(c => it(c, can.find(o => o.c === c))), ...can.filter(o => !show.includes(o.c)).sort((a, b) => cardOrd(X.d(a.c), X.d(b.c))).map(o => it(o.c, o))];
  return `${pkOpen(r, 'カードを選ぶ')}<h3>${whoQ(r)}${esc(r.text)}</h3>
<div class="pkgrid">${L.join('')}</div>
<div class="pktx">${sd ? `<b>${esc(sd.n)}</b>　${esc((gameCard(sd.id)?.text || '効果なし').replace(/\n/g, '　'))}` : can.length ? '<span class="mute">カードをタップして選んでください</span>' : ''}</div>
<div class="btns">${can.length ? `<button class="hot" ${so ? `data-o="${r.opts.indexOf(so)}"` : 'disabled'}>これにする</button><button ${sd ? `data-gi="${esc(sd.id)}"` : 'disabled'}>ⓘ 詳細</button>` : ''}${r.opts.filter(o => !can.includes(o)).map(o => `<button data-o="${r.opts.indexOf(o)}"${can.length ? '' : ' class="hot"'}>${esc(o.label)}</button>`).join('')}<button data-g="board">盤面を確認</button></div></div></div>`;
}
/* 操作の欄 */
function actH() {
  const X = M.G, r = M.req?.r;
  const top = actTop(r); if (top) return top;
  const so = selOpts(), btns = so.length && ['main', 'act'].includes(r.act) ? [] : r.opts.filter(o => ['no', 'yes', 're', 'btn', 'man', 'skill'].includes(o.k) || (r.act === 'man' && o.k === 'color')), acts = so.filter(o => o.k === 'use' || o.k === 'call' || (o.k === 'hand' && !PL.now.includes(r.act))), cols = r.act === 'man' ? [] : r.opts.filter(o => o.k === 'color');
  const at = M.sel?.[0] === 'a' && X.P[r.p].line[+M.sel.slice(1)], sc = M.sel && (at ? at.c : [...X.P[r.p].hand, X.P[r.p].set].find(c => c && 'h' + c.u === M.sel)), sd = sc && X.d(sc);
  const tip = { main: so.some(o => o.k === 'play') ? '光った場所へスワイプ（タップでもOK）' : 'カードを選ぶか、場のカードの能力を使います', act: so.length ? '相手のヨコのライバーを攻撃するか、カラーコール' : 'タテのライバーをタップ', set: 'セットへスワイプ（タップして「セットする」でもOK）', cost: '手札か、自分のライバーをタップ' }[r.act];
  const lab = o => (o.k === 'use' ? `使う（コスト${o.pay}）` : o.k === 'call' ? 'カラーコール' : o.k === 'hand' ? (r.act === 'set' ? 'セットする' : 'これにする') : o.label), did = (o, i, hot) => `<button data-o="${r.opts.indexOf(o)}" class="${o.k === 'no' && ['main', 'act', 'set'].includes(r.act) ? 'endm' : hot ? 'hot' : ''}">${esc(lab(o))}</button>`;
  const go = so.filter(o => o.k === 'play')[0];
  return `${recentH()}<div class="q">${whoQ(r)}${esc(r.text)}</div>${tip && !(sd && acts.length && r.act !== 'act') ? `<div class="tip">${tip}</div>` : ''}${sd ? `<div class="sdt"><b>${esc(sd.n)}</b>${sd.k === 'L' ? ` Lv${sd.cost}` : ''}${go ? `・コスト${go.pay}` : ''}　${esc((gameCard(sd.id)?.text || '効果なし').replace(/\n/g, '　'))}</div>` : ''}
${cols.length ? `<div class="cbtns">${cols.map(o => `<button data-o="${r.opts.indexOf(o)}" class="${o.v ? 'k' + o.v : 'ur'}" aria-label="${esc(o.label)}">${o.v ? COLN[o.v] : '？'}</button>`).join('')}</div>` : ''}
<div class="btns">${acts.map((o, i) => did(o, i, 1)).join('')}${sd ? `<button data-gi="${esc(sd.id)}">ⓘ 詳細</button>` : ''}${btns.map((o, i) => did(o, i, !acts.length && !i && o.k !== 'no' && o.k !== 'man')).join('')}</div>`;
}
/* カードの説明。いま使える【起動メイン】があれば「効果を使う」ボタンも出す（チャンネル・ステージ・ライバー） */
function skillDlg(html, c) {
  const q = M.curtain || M.board ? null : M.req, L = q ? q.r.opts.filter(o => o.k === 'skill' && o.c?.u === c.u) : [];
  openDlg(`${html}<div class="row">${L.map((o, i) => `<button value="sk${i}" class="hot">効果を使う${L.length > 1 ? i + 1 : ''}</button>`).join('')}<button value="x" class="pri">閉じる</button></div>`, v => { const m = /^sk(\d)$/.exec(v || ''); if (m) setTimeout(() => { if (M.req === q) answer(L[+m[1]]); }); });
}
function zoneDlg(z) {
  const [p, k] = z.split(','), X = M.G, P = X.P[p], r = M.curtain ? null : M.req?.r;
  if (k === 'set') { // 自分のセットカードは、裏向きでもいつでも説明を見られる。いま使えるなら「使う」ボタンも出す
    const c = P.set, g = c && gameCard(c.id); if (!c) return; if (+p !== viewer() || (isDuo() && M.curtain) || !g) return toast('裏向きのカードです');
    const can = r && !M.board && r.p === +p && r.opts.some(o => o.u === c.u && ['play', 'use'].includes(o.k));
    return openDlg(`<p class="mute m0">セットしているカード（相手には裏向き）</p>${cardInfo(g)}<div class="row">${can ? '<button value="use" class="hot">このカードを使う</button>' : ''}<button value="x" class="pri">閉じる</button></div>`, v => { if (v === 'use') { M.sel = 'h' + c.u; renderGame(); } });
  }
  if (k !== 'grave') { const s = P[k]; if (!s) return; const c = gameCard(s.c.id); return skillDlg(`${c ? cardInfo(c) : ''}${s.un.length ? `<b>下のカード（${s.un.length}）</b><div class="zgrid">${s.un.map(c => `<div>${cardH(X.d(c), { attr: `data-gi="${esc(c.id)}"` })}</div>`).join('')}</div>` : ''}`, s.c); }
  const L = P.grave.slice().sort((a, b) => cardOrd(X.d(a), X.d(b))).map(c => [c, '']);
  zoneBox(`${esc(X.names[p])}のログ`, L);
}
function tapLine(p, l) {
  const r = M.req?.r, X = M.G;
  if (r && !M.curtain && !M.board) {
    const o = r.opts.find(o => o.k === 'line' && o.p === p && o.l === l) || (r.p === p && selOpts().find(o => o.k === 'play' && o.l === l)) || (r.p !== p && selOpts().find(o => o.k === 'atk' && o.l2 === l)); if (o) return answer(o);
    if (r.p === p && r.opts.some(o => ['atk', 'call'].includes(o.k) && o.l === l)) { M.sel = M.sel === 'a' + l ? null : 'a' + l; return renderGame(); }
  }
  const st = X.P[p].line[l]; if (!st) return; const k = gameCard(st.c.id);
  skillDlg(`${k ? cardInfo(k) : ''}<p class="m0">いまのパワー <b>${X.pw(p, l)}</b>・${st.yoko ? 'ヨコ' : 'タテ'}・色 ${[...X.colors(p, l)].map(c => COLN[c]).join('') || 'なし'}${st.hold ? '・次のスタートフェイズにタテにならない' : ''}${st.tmp.nocall ? '・このターンはカラーコールできない' : ''}</p>`, st.c);
}
/* 選んでいるカードを、光った場所（セット・ステージ・相手のカラーライン）に置く。スワイプで離した時・タップした時 */
function toZone(z) {
  const r = M.req?.r; if (!r || M.curtain || M.board) return false; const L = selOpts(), k = (z.dataset.zi || '').split(',')[1];
  const o = z.dataset.call ? L.find(o => o.k === 'call') : k === 'set' && r.act === 'set' ? L.find(o => o.k === 'hand') : k !== 'grave' ? L.find(o => o.k === 'use') : null; if (o) answer(o); return !!o;
}
