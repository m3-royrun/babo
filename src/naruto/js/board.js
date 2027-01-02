/* ナルトカード — board.js：盤面の描き方（場所の並びは、公式のプレイシートに合わせる） */
const LN = [0, 1, 2, 3, 4];
const goLine = (r, so, p, l) => !!r && (r.opts.some(o => o.k === 'line' && o.p === p && o.l === l) || (r.p === p && so.some(o => (o.k === 'play' && o.l === l) || (o.k === 'ex' && l < LD && !M.G.P[p].line[l]))) || (r.p !== p && so.some(o => o.k === 'atk' && o.l2 === l)));
const canLine = (r, p, l) => !!r && r.p === p && r.opts.some(o => ['atk', 'skill', 'rec'].includes(o.k) && o.l === l);
/* キャラ・リーダー1枚：上の左＝DMG、下＝パワーとHP（リーダーはライフ） */
function spotH(p, l) {
  const X = M.G, r = M.curtain ? null : M.req?.r, so = selOpts(), s = X.at(p, l), A = X.at0, go = goLine(r, so, p, l), d = s && X.d(s.c), pw = s && X.pw(p, l), dm = s && X.dm(p, l), hp = s && X.hpLeft(p, l), big = l === LD;
  const bt = A && ((A.p === p && A.l === l) || (A.p !== p && A.l2 === l)), up = (a, b) => (a > b ? 'up' : a < b ? 'low' : '');
  return `<div class="sl ${big ? 'ldr' : ''} ${bt ? 'bt' : ''} ${go ? 'go' : ''} ${canLine(r, p, l) ? 'can' : ''} ${M.sel === 'a' + l && r?.p === p ? 'sel' : ''}" data-l="${p},${l}" role="button" tabindex="0" aria-label="${esc(X.names[p])} ${big ? 'リーダー' : `${l + 1}番目`}${d ? ` ${esc(d.n)} DMG${dm} パワー${pw} ${big ? 'ライフ' : 'HP'}${hp}${s.rest ? ' レスト' : ''}` : ' 空き'}">${s ? `${cardH(d, { tag: 'div', cls: `${s.rest ? 'dn' : ''} ${X.fresh === s.c.u ? 'new' : ''}` })}<span class="cs ${up(dm, d.dmg)}">${dm}</span>${s.rest ? '<span class="dw">レスト</span>' : ''}${s.neg ? '<span class="un">無効</span>' : s.lock >= X.round ? '<span class="un">不可</span>' : ''}<span class="pv"><b class="${up(pw, d.pow)}">${pw}</b>${big ? '' : `<b class="hp ${up(hp, d.hp)}">${Math.max(0, hp)}</b>`}</span>` : go ? 'ここに<br>出す' : ''}</div>`;
}
/* 1人分の盤面。並びは公式のプレイシートと同じ：上にキャラクターエリア（右にライフ）、真ん中に サポート・リーダー・デッキ、下に チャクラ・登場カード・トラッシュ。相手の側（top）は180度回した形 */
function boardH(p, top) {
  const X = M.G, P = X.P[p], r = M.curtain ? null : M.req?.r, so = selOpts(), mine = r && r.p === p, n = esc(X.names[p]), rev = L => (top ? L.reverse() : L).join('');
  const ln = `<div class="zn lines">${LN.map(l => spotH(p, l)).join('')}</div>`, lf = `<div class="zn lf ${P.life <= 5 ? 'hot' : ''}" role="img" aria-label="${n}のライフ${P.life}"><small>LIFE</small><strong>${P.life}</strong></div>`;
  const set = mine && so.some(o => o.k === 'set'), sz = `<div class="zn sz ${set ? 'go' : ''}"><span class="lb">サポート</span>${rev(Array.from({ length: RULE.sup }, (_, i) => { const c = P.sup[i], can = c && mine && r.opts.some(o => o.k === 'use' && o.u === c.u); return c ? `<button type="button" class="stb ${can ? 'can' : ''} ${M.sel === 'h' + c.u ? 'sel' : ''}" data-sup="${p},${i}" data-hu="${c.u}" aria-label="${n}の伏せたサポート${i + 1}"></button>` : '<i></i>'; }))}</div>`;
  const kz = `<div class="zn kz" role="img" aria-label="${n}のチャクラ 表${P.chk}枚・裏${RULE.chakra - P.chk}枚"><span class="lb">チャクラ</span>${rev(Array.from({ length: RULE.chakra }, (_, i) => `<i class="${i < P.chk ? 'on' : ''}"></i>`))}</div>`;
  const sm = `<div class="zn sm ${P.summon ? 'on' : ''}" role="img" aria-label="${n}の登場カードは${P.summon ? '使える' : '使った'}"><i>登場</i></div>`, ld = `<div class="zn lz">${spotH(p, LD)}</div>`;
  const g = P.grave.at(-1), dk = `<div class="zn dz" aria-label="${n}のデッキ${P.deck.length}枚"><span class="lb">デッキ</span><div class="dkb">${P.deck.length ? '忍' : ''}</div><strong>${P.deck.length}</strong></div>`;
  const tr = `<div class="zn tr" data-zi="${p},grave" role="button" tabindex="0" aria-label="${n}のトラッシュ${P.grave.length}枚。押すと一覧">${g ? cardH(X.d(g), { tag: 'div' }) : '<small>TRASH</small>'}<strong>${P.grave.length}</strong></div>`;
  return `<div class="bd p${p} ${top ? 'op' : 'me'} ${X.turn === p && X.round && X.winner === null ? 'on' : ''}">${ln}${lf}${sz}${ld}${dk}${kz}${sm}${tr}</div>`;
}
