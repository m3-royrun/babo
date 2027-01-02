/* ナルトカード — ui.js：カードの見せ方 */
const numStr = c => `DMG${c.dmg}・パワー${c.pow}・${c.k === 'L' ? 'LIFE' : 'HP'}${c.hp}`;
const stStr = c => `${c.dmg}/${c.pow}/${c.hp}`;
const subLine = c => [KINDN[c.k], COLN[c.c], numStr(c), supOf(c) ? `チャクラ${c.cost}` : '', c.aff].filter(Boolean).join('・');
function cardInfo(c) {
  const m = [['収録', c.set.join('、')], ['イラスト', c.grade]].filter(x => x[1]);
  return `${ciTop(c)}
<div><span class="tag hc-${esc(c.c)}">${COLN[c.c]}</span><span class="tag">${KINDN[c.k]}</span><span class="tag">DMG ${c.dmg}</span><span class="tag">パワー ${c.pow}</span><span class="tag">${c.k === 'L' ? 'LIFE' : 'HP'} ${c.hp}</span>${supOf(c) ? `<span class="tag kw">サポート：チャクラ${c.cost}</span>` : ''}${c.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>
${ciText(c)}${ciMeta(m)}</div>`;
}
/* 対戦の盤面で使うカード1枚。画像があれば絵だけ、なければ名前と色の絵柄 */
function cardH(d, o = {}) {
  const im = IMG[d.id], tag = o.tag || 'button', S = supOf(d);
  return `<${tag} data-cid="${esc(d.id)}" class="cd c${esc(d.c || '')} ${esc(d.k)} ${im ? 'im' : ''} ${o.cls || ''}" ${o.attr || ''} ${o.tag ? '' : 'type="button"'} aria-label="${esc(d.n)} ${numStr(d)}${S ? ` サポート チャクラ${d.cost}` : ''}">${im ? `<img src="${im}" alt="">` : ''}<span class="m">${esc([...d.n][0] || '')}</span>${S ? `<span class="co">${d.cost}</span>` : d.k === 'X' ? '<span class="ex">EX</span>' : ''}<span class="nm">${esc(d.n)}</span><span class="pw">${d.dmg}<i>/</i>${d.pow}<i>/</i>${d.hp}</span></${tag}>`;
}
