/* ほろるーむ — board.js：盤面の描き方（ハート・エナ・ワザゾーン・山札・墓地・ライン） */
const HEART = 'M10 18C3 12 1 9 1 6a4.6 4.6 0 0 1 9-2 4.6 4.6 0 0 1 9 2c0 3-2 6-9 12z';
const heartI = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="' + HEART + '" fill="#fff"/></svg>';
/* 1人分の盤面。並びは公式のプレイシートと同じ（top は相手側＝上下が逆）
 * flip は2人対面の上側：盤面ごと180度回すので、ラインの並びを逆にして、同じ番号のラインが向き合うようにする */
function boardH(p, top, flip) {
  const X = M.G, P = X.P[p], r = M.curtain ? null : M.req?.r, dn = P.hearts.filter(h => h.down).length, free = P.ena.filter(e => !e.used).length;
  const eo = new Set(r && r.p === p ? r.opts.filter(o => o.k === 'ena').map(o => o.i) : []);
  const cols = Object.keys(COLN).map(c => [c, P.ena.filter(e => X.d(e.c).c === c).length]).filter(x => x[1]).map(([c, n]) => COLN[c] + n).join(' ');
  const hz = `<div class="zn hz" role="img" aria-label="${esc(X.names[p])}のハート${P.hearts.length}枚、うちダウン${dn}枚"><span class="lb">ハート</span>${P.hearts.slice().reverse().map((h, i) => `<div class="${h.down ? 'd' : ''}" style="z-index:${20 - Math.min(19, i)}"><div class="h">${heartI}</div></div>`).join('') || (!X.round ? '' : '<span class="zero">次の<br>ダメージで<br>負け</span>')}<strong>${P.hearts.length}</strong></div>`;
  const ena = `<div class="zn ez" data-zi="${p},ena" role="button" tabindex="0" aria-label="${esc(X.names[p])}のエナ。未使用${free}枚、全部で${P.ena.length}枚。押すと一覧"><span class="lb">エナ ${free}/${P.ena.length}${cols ? '　' + cols : ''}</span>${P.ena.map((e, i) => ({ e, i })).sort((a, b) => a.e.used - b.e.used).map(({ e, i }) => `<div>${cardH(X.d(e.c), { tag: 'div', cls: `${e.used ? 'u' : ''} ${eo.has(i) ? 'pk' : ''} ${M.sel === 'e' + i ? 'sel' : ''}`, attr: eo.has(i) ? `data-pk="e${i}"` : '' })}</div>`).join('')}</div>`;
  const any = P.zone.some(z => z.length);
  const wz = `<div class="zn wz">${any ? '' : '<em>ワザゾーン</em>'}${LN(flip).map(l => [P.zone[l], l]).map(([z, l]) => `<div>${z.length ? `<button class="${X.d(z[z.length - 1].c).c}" data-g="zinfo" data-z="${p},w${l}">${z.length > 1 ? z.length + '枚' : z[0].as === 'W' ? '技' : ''}+${z.reduce((t, q) => t + X.zpow(p, l, q), 0)}</button>` : ''}</div>`).join('')}</div>`;
  const g = P.grave[P.grave.length - 1];
  const rt = `<div class="bdr"><div class="zn" style="cursor:default"><span class="lb">山札</span><div class="dkb">${P.deck.length ? '妖' : ''}</div><strong>${P.deck.length}</strong></div><div class="zn" data-zi="${p},grave" role="button" tabindex="0" aria-label="${esc(X.names[p])}の墓地${P.grave.length}枚。押すと一覧"><span class="lb">墓地</span>${g ? cardH(X.d(g), { tag: 'div' }) : ''}<strong>${P.grave.length}</strong></div></div>`;
  const parts = [linesH(p, flip), wz, ena];
  return `<div class="bd p${p} ${top && !flip ? 'op' : 'me'} ${flip ? 'flip' : ''} ${X.turn === p && X.round && X.winner === null ? 'on' : ''}">${hz}<div class="bdc">${(top && !flip ? parts.reverse() : parts).join('')}</div>${rt}</div>`;
}
const LN = flip => (flip ? [4, 3, 2, 1, 0] : [0, 1, 2, 3, 4]);
function linesH(p, flip) {
  const X = M.G, r = M.req?.r, so = selOpts();
  return `<div class="zn lines">${LN(flip).map(l => {
    const s = X.P[p].line[l], go = r && !M.curtain && (r.opts.some(o => o.k === 'line' && o.p === p && o.l === l) || (r.p === p && so.some(o => o.k === 'play' && o.l === l)));
    const c = s && X.top(p, l), d = c && X.d(c), pw = s && X.pw(p, l);
    return `<div class="sl ${X.bl === l ? 'bt' : ''} ${go ? 'go' : ''} ${d ? d.c : ''}" data-l="${p},${l}" role="button" tabindex="0" aria-label="${esc(X.names[p])} 第${l + 1}ライン${d ? ` ${esc(d.n)} パワー${pw}${s.down ? ' ダウン' : ''}` : ''}">${s ? `${cardH(d, { tag: 'div', cls: `${s.down ? 'dn' : ''} ${X.fresh === c.u ? 'new' : ''}` })}<span class="cs">${X.cost(p, l)}</span>${s.cs.length > 1 ? `<span class="un">下${s.cs.length - 1}</span>` : ''}${s.down ? '<span class="dw">ダウン</span>' : ''}<span class="pv ${pw > d.pow ? 'up' : ''}">${pw}</span>` : go ? 'ここに<br>出す' : ''}</div>`;
  }).join('')}</div>`;
}
