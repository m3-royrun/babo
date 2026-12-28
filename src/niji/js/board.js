/* にじるーむ — board.js：盤面の描き方（にじエリア・カラーライン・チャンネル/ステージ/セット・デッキ・ログ・ライバー） */
const LN = [0, 1, 2, 3, 4];
/* 配置は公式のプレイシートに合わせる：左にカラーライン、上から 場 → セット・チャンネル・ステージ → にじエリア（R〜V）、右にデッキとログ。
 * 相手の側（top）は、向かい合って座った時と同じ180度回した形（相手のカラーラインは右） */
/* 盤面のライバーを選んだ時の印：'a' + 場所（アクションフェイズ） */
function boardH(p, top) {
  const X = M.G, P = X.P[p], r = M.curtain ? null : M.req?.r, so = selOpts(), mine = r && r.p === p;
  /* にじエリア：この人の側に7色そろうと、相手の勝ち */
  const nz = `<div class="zn nz ${P.niji.length >= 6 ? 'hot' : ''}" role="img" aria-label="${esc(X.names[p])}のにじエリア${P.niji.length}枚${P.niji.length ? '：' + P.niji.map(c => COLJ[c]).join('・') : ''}">${(top ? [...COLS7].reverse() : [...COLS7]).map(c => `<i class="k${c}${P.niji.includes(c) ? ' in' : ''}">${COLN[c]}</i>`).join('')}<strong>${P.niji.length}<small>/7</small></strong></div>`;
  /* カラーライン：裏のカードは色を出さない */
  const cgo = new Set(r ? r.opts.filter(o => o.k === 'color' && o.p === p).map(o => o.i) : []), call = so.some(o => o.k === 'call') && r.p !== p;
  const cz = `<div class="zn cz ${call ? 'go' : ''}" ${call ? 'data-call="1" role="button" tabindex="0"' : ''} aria-label="${esc(X.names[p])}のカラーライン"><span class="lb">カラー</span>${P.col.map((z, i) => (z ? `<${cgo.has(i) ? 'button type="button"' : 'div'} class="${z.up ? 'k' + z.c : 'ur'} ${cgo.has(i) ? 'go' : ''}" ${cgo.has(i) ? `data-col="${p},${i}"` : ''} aria-label="${i + 1}番目 ${z.up ? COLJ[z.c] : '裏'}">${z.up ? COLN[z.c] : ''}</${cgo.has(i) ? 'button' : 'div'}>` : '<div class="no"></div>')).reduce((t, h) => (top ? h + t : t + h), '')}</div>`;
  const use = mine && so.some(o => o.k === 'use'), set = mine && r.act === 'set', sk = u => mine && r.opts.some(o => o.k === 'skill' && o.c.u === u);
  const slot = (lb, k, c, un, x = '') => `<div class="ss ${x}" ${c || k === 'set' ? `data-zi="${p},${k}" role="button" tabindex="0"` : ''} aria-label="${esc(X.names[p])}の${lb}${c && c.id !== '?' && k !== 'set' ? '：' + esc(X.d(c).n) : c ? '：あり' : '：なし'}"><span class="lb">${lb}</span>${c ? (k === 'set' ? `<div class="stb ${mine && r.opts.some(o => o.u === c.u) ? 'can' : ''} ${M.sel === 'h' + c.u ? 'sel' : ''}"></div>` : cardH(X.d(c), { tag: 'div', cls: sk(c.u) ? 'can' : '' })) : ''}${un ? `<span class="un">下${un}</span>` : ''}</div>`;
  const zs = [slot('セット', 'set', P.set, 0, set ? 'go' : ''), slot('チャンネル', 'ch', P.ch?.c, P.ch?.un.length), slot('ステージ', 'stage', P.stage?.c, P.stage?.un.length, use ? 'go' : '')];
  const ez = `<div class="zn ez">${(top ? zs.reverse() : zs).join('')}</div>`;
  const g = P.grave[P.grave.length - 1];
  const dk = `<div class="zn" style="cursor:default"><span class="lb">デッキ</span><div class="dkb">${P.deck.length ? '虹' : ''}</div><strong>${P.deck.length}</strong></div>`,
    lg = `<div class="zn" data-zi="${p},grave" role="button" tabindex="0" aria-label="${esc(X.names[p])}のログ${P.grave.length}枚。押すと一覧"><span class="lb">ログ</span>${g ? cardH(X.d(g), { tag: 'div' }) : ''}<strong>${P.grave.length}</strong></div>`, rt = `<div class="bdr">${top ? lg + dk : dk + lg}</div>`;
  const parts = [linesH(p), ez, nz];
  return `<div class="bd p${p} ${top ? 'op' : 'me'} ${X.turn === p && X.round && X.winner === null ? 'on' : ''}">${top ? rt : cz}<div class="bdc">${(top ? parts.reverse() : parts).join('')}</div>${top ? cz : rt}</div>`;
}
function linesH(p) {
  const X = M.G, r = M.curtain ? null : M.req?.r, so = selOpts(), B = X.bt;
  return `<div class="zn lines">${LN.map(l => {
    const s = X.P[p].line[l], c = s && s.c, d = c && X.d(c), pw = s && X.pw(p, l);
    const go = r && (r.opts.some(o => o.k === 'line' && o.p === p && o.l === l) || (r.p === p && so.some(o => o.k === 'play' && o.l === l)) || (r.p !== p && so.some(o => o.k === 'atk' && o.l2 === l)));
    const can = r && r.p === p && r.opts.some(o => ((o.k === 'atk' || o.k === 'call') && o.l === l) || (o.k === 'skill' && c && o.c.u === c.u)), bt = B && ((B.p === p && B.l === l) || (B.p !== p && B.l2 === l));
    return `<div class="sl ${bt ? 'bt' : ''} ${go ? 'go' : ''} ${can ? 'can' : ''} ${M.sel === 'a' + l && r?.p === p ? 'sel' : ''}" data-l="${p},${l}" role="button" tabindex="0" aria-label="${esc(X.names[p])} ${l + 1}番目${d ? ` ${esc(d.n)} パワー${pw}${s.yoko ? ' ヨコ' : ' タテ'}` : ' 空き'}">${s ? `${cardH(d, { tag: 'div', cls: `${s.yoko ? 'dn' : ''} ${X.fresh === c.u ? 'new' : ''}` })}<span class="cs">${d.cost}</span>${dots(X.colors(p, l))}${s.un.length ? `<span class="un">下${s.un.length}</span>` : ''}${s.yoko ? `<span class="dw">${s.hold ? 'ヨコ固定' : 'ヨコ'}</span>` : ''}<span class="pv ${pw > d.pow ? 'up' : pw < d.pow ? 'low' : ''}">${pw > 99999 ? '∞' : pw}</span>` : go ? 'ここに<br>出す' : ''}</div>`;
  }).join('')}</div>`;
}
