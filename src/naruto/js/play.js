/* ナルトカード — play.js：対戦画面のうち、このゲームだけの部分（本体は card/d-play.js） */
const PLH_UNIT = { name: '残りライフ', label: '残りライフ' };
const PL = {
  pick: true, // 先攻・後攻は、無作為に選ばれた人が選ぶ
  score: p => p.life, gc: e => ({ tags: tagsOf(e) }), now: [], turn: 'ターン', slow: ['main', 'res'], fast: 200, ev: { note: 550, atk: 420, fx: 90 },
  sub: X => (X.at0 ? 'アタック' : X.phase), mid: X => PHN.map(n => `<div class="${X.phase === n ? 'on' : ''}">${n}</div>`).join(''),
  grab: (e, r) => { const h = e.target.closest('.hh [data-h]'), s = e.target.closest('[data-l]'); return h ? [h, 'h' + h.dataset.h] : s && +s.dataset.l[0] === r.p && s.querySelector('.cd') ? [s.querySelector('.cd'), 'a' + s.dataset.l.split(',')[1]] : null; },
  drag: o => ['play', 'ex', 'set', 'atk'].includes(o.k), drop: at => !!at.closest('.sz.go') && toSup(),
  tap(q) {
    const b = q('[data-sup]'); if (!b) return !!q('.sz.go') && toSup(); const [p, i] = b.dataset.sup.split(',').map(Number), c = M.G.P[p].sup[i], r = M.curtain || M.board ? null : M.req?.r; if (!c) return true;
    if (r?.p === p && r.opts.some(o => o.k === 'use' && o.u === c.u)) { M.sel = M.sel === 'h' + c.u ? null : 'h' + c.u; renderGame(); return true; }
    if (q('.sz.go')) return toSup(); const g = !(isDuo() && M.curtain) && (p === viewer() || G.mode === 'hot') && c.id !== '?' && gameCard(c.id); g ? cardDlg(g) : toast('伏せられたサポートです'); return true;
  },
};
const okey = o => (['play', 'ex', 'set', 'use', 'hand'].includes(o.k) ? 'h' + o.u : o.k === 'card' ? 'c' + o.u : ['atk', 'skill', 'rec'].includes(o.k) ? 'a' + o.l : '');
const toSup = () => { const o = selOpts().find(o => o.k === 'set'); if (o) answer(o); return !!o; };
function handH(p, open) {
  const X = M.G, r = M.curtain ? null : M.req?.r; if (!open) return X.P[p].hand.map(() => '<div class="hbk"></div>').join('');
  const can = new Set(r && r.p === p ? r.opts.filter(o => o.u).map(o => o.u) : []);
  return X.P[p].hand.slice().sort((a, b) => cardOrd(X.d(a), X.d(b))).map(c => cardH(X.d(c), { cls: `${M.sel === 'h' + c.u ? 'sel' : ''} ${r && r.p === p && ['main', 'card'].includes(r.act) && !can.has(c.u) ? 'no' : ''}`, attr: `data-h="${c.u}"` })).join('');
}
/* トラッシュ・デッキからカードを選ぶ場面は、盤面の上に大きく出す */
const bigPick = () => { const r = M.curtain || G.over || G.online?.ended ? null : M.req?.r; return r && r.opts.some(o => o.k === 'card') ? r : null; };
const pickH = () => { const r = bigPick(); return !r || M.board ? '' : pickBox(r, r.opts.filter(o => o.k === 'card'), { name: (c, o) => o?.label || M.G.d(c).n }); };
/* 操作の欄 */
function actH() {
  const X = M.G, r = M.req?.r, tp = actTop(r); if (tp) return tp;
  const so = selOpts(), ix = o => r.opts.indexOf(o), atk = so.filter(o => o.k === 'atk'), acts = so.filter(o => ['ex', 'set', 'use', 'skill', 'rec', 'hand'].includes(o.k)), face = atk.find(o => o.l2 === LD), play = so.some(o => o.k === 'play');
  const sc = so[0]?.c || (M.sel && [...X.P[r.p].hand, ...X.P[r.p].sup].find(c => 'h' + c.u === M.sel)) || (M.sel?.[0] === 'a' ? X.top(r.p, +M.sel.slice(1)) : null), sd = sc && X.d(sc);
  const tip = r.act === 'res' ? (so.length ? '' : '光っている、伏せたカードか手札をタップ') : atk.length ? '光った相手をタップするとアタック' : play ? '光った場所へスワイプ（タップでもOK）' : sd ? '' : r.act === 'main' ? '手札か、場のカードをタップ' : r.act === 'tgt' ? '光ったカードをタップ' : '手札をタップ';
  const lab = o => ({ ex: '登場させる', set: '伏せる', use: `サポートを使う（チャクラ${o.pay}）`, skill: '起動メインを使う', rec: 'チャクラを回復', hand: 'これにする' })[o.k] || o.label, b = (o, c = '') => `<button data-o="${ix(o)}" class="${c}">${esc(lab(o))}</button>`, rest = r.opts.filter(o => ['yes', 're', 'btn', 'no'].includes(o.k));
  return `${recentH()}<div class="q">${whoQ(r)}${esc(r.text)}</div>${tip ? `<div class="tip">${tip}</div>` : ''}${sd ? `<div class="sdt"><b>${esc(sd.n)}</b> DMG${sd.dmg}・パワー${sd.pow}・${sd.k === 'L' ? 'LIFE' : 'HP'}${sd.hp}　${esc((gameCard(sd.id)?.text || '効果なし').replace(/\n/g, '　'))}</div>` : ''}
<div class="btns">${acts.map(o => b(o, 'hot')).join('')}${face ? `<button data-o="${ix(face)}" class="hot">リーダーにアタック</button>` : ''}${sd ? `<button data-gi="${esc(sd.id)}">ⓘ 詳細</button>` : ''}${so.length && r.act === 'main' ? '' : rest.map((o, i) => b(o, o.k === 'no' && r.act === 'main' ? 'endm' : o.k !== 'no' && !i ? 'hot' : '')).join('')}</div>`;
}
function zoneDlg(z) { const p = +z.split(',')[0]; zoneBox(`${esc(M.G.names[p])}のトラッシュ`, M.G.P[p].grave.map(c => [c, '']), '落とした順'); }
function tapLine(p, l) {
  const r = M.req?.r, X = M.G, s = X.at(p, l);
  if (r && !M.curtain && !M.board) {
    const so = selOpts(), o = r.opts.find(o => o.k === 'line' && o.p === p && o.l === l) || (r.p === p && !s && so.find(o => (o.k === 'play' && o.l === l) || o.k === 'ex')) || (r.p !== p && so.find(o => o.k === 'atk' && o.l2 === l)); if (o) return answer(o);
    if (canLine(r, p, l)) { M.sel = M.sel === 'a' + l ? null : 'a' + l; return renderGame(); }
  }
  if (!s) return; const k = gameCard(s.c.id), now = `DMG <b>${X.dm(p, l)}</b>・パワー <b>${X.pw(p, l)}</b>・${l === LD ? 'ライフ' : 'のこりHP'} <b>${Math.max(0, X.hpLeft(p, l))}</b>`;
  openDlg(`${k ? cardInfo(k) : ''}<p class="m0">いま：${now}・${s.rest ? 'レスト' : 'アクティブ'}${s.neg ? '・効果は無効' : ''}${s.lock >= X.round ? '・次のターンまでアタックできない' : ''}${s.tmp.imm ? '・相手のサポートの効果を受けない' : ''}</p><button value="x" class="pri">閉じる</button>`);
}
