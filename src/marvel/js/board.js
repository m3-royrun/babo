/* まべるーむ — board.js：盤面の描き方（タイムライン・バトル4か所・ベース・デッキ・リトリート・ヴォイド）
 * バトルは、公式のプレイマットのひし形を横1列にちぢめた形：左ウィング・フロント（少し前）・バック（少し後ろ）・右ウィング */
const VIEW4 = [1, 0, 3, 2];
function slotH(p, l) {
  const X = M.G, r = M.curtain ? null : M.req?.r, so = SO(), B = X.bt, s = X.P[p].line[l], c = s?.c, me = r && r.p === p, base = !isB(l);
  const go = r && (r.opts.some(o => (o.k === 'line' || o.k === 'slot' || o.k === 'block') && o.p === p && o.l === l) || (me && so.some(o => (o.k === 'play' && o.l === l) || ((o.k === 'mv' || o.k === 'sw') && o.l2 === l))) || (!me && so.some(o => o.k === 'atk' && o.l2 === l)));
  const can = me && !go && r.opts.some(o => (['atk', 'mv', 'sw'].includes(o.k) && o.l === l) || (o.k === 'skill' && c && (o.c.u === c.u || s.un.some(u => u.u === o.c.u)))), bt = B && isB(l) && ((B.p === p && B.l === l) || (B.p !== p && B.l2 === l)), paid = c && (r?.sel || []).includes(c.u);
  const cls = `sl ${base ? 'bs' : 'w' + l} ${bt ? 'bt' : ''} ${go ? 'go' : ''} ${can ? 'can' : ''} ${can && c && r.act === 'main' && r.opts.some(o => o.k === 'skill' && (o.c.u === c.u || s.un.some(u => u.u === o.c.u))) ? 'sk' : ''} ${paid || (M.sel === 'a' + l && me) ? 'sel' : ''}`, nm = `${esc(X.names[p])} ${locN(l)}`;
  if (!s) return `<div class="${cls}" data-l="${p},${l}" role="button" tabindex="0" aria-label="${nm} 空き">${base ? '' : `<em>${LOCN[l].replace(/（.*/, '')}</em>`}${go ? `<span class="hr">${!me ? '攻撃' : base ? '＋' : 'ここに<br>出す'}</span>` : ''}</div>`;
  if (s.set) return `<div class="${cls}" data-l="${p},${l}" role="button" tabindex="0" aria-label="${nm} セットカード"><div class="stb"></div></div>`;
  const d = X.d(c), pw = X.pw(p, l), rg = X.rg(p, l), lv = X.lv(p, l);
  return `<div class="${cls}" data-l="${p},${l}" role="button" tabindex="0" aria-label="${nm} ${esc(trN(d.n))} レベル${lv} パワー${pw} レンジ${rg}">${cardH(d, { tag: 'div', cls: X.fresh === c.u ? 'new' : '' })}<span class="cs c${esc(d.c[0])}">${lv}</span>${s.un.length ? `<span class="un">付${s.un.length}</span>` : ''}${s.tmp.did ? '<span class="dw">攻撃ずみ</span>' : ''}<span class="pv ${pw > d.pow ? 'up' : pw < d.pow ? 'low' : ''}"><small class="${rg !== d.rg ? 'up' : ''}">R${rg}</small>${pw}</span></div>`;
}
function boardH(p, top) {
  const X = M.G, P = X.P[p], n = P.tl;
  const tl = `<div class="zn tl ${n >= WIN_N - 2 ? 'hot' : ''}" role="img" aria-label="${esc(X.names[p])}のラッシュポイント ${n}枚"><span class="lb">RUSH</span>${Array.from({ length: WIN_N }, (_, i) => `<i class="${i >= WIN_N - n ? 'on' : ''}"></i>`).join('')}<strong>${n}<small>/${WIN_N}</small></strong></div>`;
  const pile = (k, lb, L) => { const g = L[L.length - 1]; return `<div class="zn" data-zi="${p},${k}" role="button" tabindex="0" aria-label="${esc(X.names[p])}の${lb}${L.length}枚。押すと一覧"><span class="lb">${lb}</span>${g ? cardH(X.d(g), { tag: 'div' }) : ''}<strong>${L.length}</strong></div>`; };
  const rt = `<div class="bdr r3"><div class="zn" style="cursor:default"><span class="lb">デッキ</span><div class="dkb">${P.deck.length ? 'HR' : ''}</div><strong>${P.deck.length}</strong></div>${pile('grave', 'リトリート', P.grave)}${pile('void', 'ヴォイド', P.void)}</div>`;
  const parts = [`<div class="zn b4">${(top ? VIEW4.slice().reverse() : VIEW4).map(l => slotH(p, l)).join('')}</div>`, `<div class="zn b6"><span class="lb">ベース</span>${BS.map(l => slotH(p, l)).join('')}</div>`];
  return `<div class="bd p${p} ${top ? 'op' : 'me'} ${X.turn === p && X.round && X.winner === null ? 'on' : ''}">${tl}<div class="bdc">${(top ? parts.reverse() : parts).join('')}</div>${rt}</div>`;
}
