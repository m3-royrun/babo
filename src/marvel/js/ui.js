/* まべるーむ — ui.js：カードの見せ方（ばぼるーむの 03-ui-common.js の同じ名前の関数を、ヒーローラッシュ用に置きかえる） */
const stStr = c => `Lv${c.cost}・${c.pow}`;
const subLine = c => [colN(c.c), `Lv${c.cost}`, `パワー${c.pow}`, `レンジ${c.rg}`, c.aff].filter(Boolean).join('・');
const textOf = c => (JP ? c.ja : c.text) || '';
/* カードの文。英語も日本語訳も、カードと同じ見た目（種類は色つきの札、場所は黒い札）で出す */
const TXC = { TRIG: 't', 誘発: 't', AUTO: 'a', 常時: 'a', ACTI: 'c', 起動: 'c', 'COUNTER·ACTI': 'c', 対抗起動: 'c' };
function richH(t) {
  return esc(t).replace(/(COUNTER ?[·・] ?ACTI|TRIG|AUTO|ACTI|対抗起動|誘発|常時|起動) ?【([^】]*)】 ?[：:]?/g, (m, k, z, i) => `${i && t ? '<br>' : ''}<i class="fk ${TXC[k.replace(/ ?[·・] ?/, '·')]}">${k}</i><i class="fz">${z}</i>`)
    .replace(/(^|\n)【(.+?)】（/g, '$1<i class="fk k">$2</i>（').replace(/\b(UNIQUE|BLOCK|DOUBLE ATTACK|ASSAULT|AIR STRIKE|QUICK ATTACK|ONSLAUGHT|COUNTER(?! ?[·・]))\b(?=[ (（]|$)/g, '<i class="fk k">$1</i>').replace(/\n/g, '<br>').replace(/(?:<br>){2,}/g, '<br>');
}
/* カードの絵の、文のところだけに日本語訳を重ねる（下にそろえ、英語の文がかくれる高さにする） */
const jaOver = c => (JP && c.ja && !c.sum ? `<div class="jov" lang="ja" style="--ln:${Math.min(16, Math.ceil(c.text.length / 58) + (c.text.match(/【/g) || []).length * 0.2)}"><div>${richH(c.ja)}</div></div>` : '');
function cardInfo(c) {
  const im = IMG[c.id], m = [['収録', c.set.join('、')]].filter(x => x[1]);
  return `<div class="ci${im ? ' hasimg' : ''}" data-ci-id="${esc(c.id)}">${im ? `<div class="cimg" style="${imgCss(c.id)}">${JP && c.jn ? `<div class="jnm" lang="ja" style="--n:${[...c.jn].length}">${esc(c.jn)}</div>` : ''}${jaOver(c)}</div>` : ''}<div class="t"><b>${esc(c.name)}</b><span class="mute">${esc(c.no)}${c.rar ? ` <span class="tag">${esc(c.rar)}</span>` : ''}</span></div>
<div>${[...c.c].map(x => `<span class="tag hc-${x}">${COLN[x]}</span>`).join('')}<span class="tag">Lv ${c.cost}</span><span class="tag">パワー ${c.pow}</span><span class="tag">レンジ ${c.rg}</span>${c.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>
${c.text ? `<div class="ctext mtx"><button type="button" class="jbt" data-jp="1" aria-pressed="${JP}">${JP ? 'English' : '日本語訳'}</button>${richH(textOf(c))}${c.sum ? '<div class="mute fs13">（要約。公式の文はまだ取り込まれていません）</div>' : ''}</div>` : '<div class="ctext mute">効果なし</div>'}${ENT[c.id]?.miss?.length ? '<div class="bad fs13">自動で処理できない効果があります。対戦では「手動で動かす」で補ってください</div>' : ''}${m.length ? `<div class="mute fs13">${m.map(([k, v]) => `${k}：${esc(v)}`).join('<br>')}</div>` : ''}</div>`;
}
/* 日本語訳 ⇔ 英語。開いている詳細も、その場で入れかえる */
function setJP(v) {
  JP = !!v; store.set('jp', JP); document.querySelectorAll('.ci[data-ci-id]').forEach(e => { const c = card(e.dataset.ciId) || gameCardOf(e.dataset.ciId); if (c) e.outerHTML = cardInfo(c); });
  const k = $('#gjp'); if (k) k.checked = JP; if (view === 'game') renderGame(); else if (view === 'decks' && !dlg.open) renderDecksKeep();
}
const gameCardOf = id => (typeof gameCard === 'function' ? gameCard(id) : null);
document.addEventListener('click', e => { const b = e.target.closest('[data-jp]'); if (b) { e.preventDefault(); e.stopPropagation(); setJP(!JP); } }, true);
document.addEventListener('change', e => { if (e.target.id === 'gjp') setJP(e.target.checked); });
/* 対戦の盤面で使うカード1枚。画像があれば絵だけ、なければ名前と色の絵柄 */
function cardH(d, o = {}) {
  const pw = o.pw ?? d.pow, im = IMG[d.id], tag = o.tag || 'button', nm = charName(trN(d.n)), jn = im && JP && JNM.has(d.n);
  return `<${tag} data-cid="${esc(d.id)}" class="cd c${esc((d.c || '')[0] || '')} ${im ? 'im' : ''} ${o.cls || ''}" ${o.attr || ''} ${o.tag ? '' : 'type="button"'} aria-label="${esc(trN(d.n))} レベル${d.cost} パワー${pw} レンジ${d.rg}">${im ? `<img src="${im}" alt="">` : ''}${jn ? `<span class="jn" style="--n:${[...nm].length}">${esc(nm)}</span>` : ''}<span class="m">${esc([...nm][0] || '')}</span><span class="co">${d.cost}</span><span class="nm">${esc(nm)}</span><span class="pw ${pw > d.pow ? 'up' : ''}">${pw}</span></${tag}>`;
}
