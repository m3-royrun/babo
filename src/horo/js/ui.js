/* ほろるーむ — ui.js：カードの見せ方（ばぼるーむの 03-ui-common.js の同じ名前の関数を、ホロビート用に置きかえる） */
const KIND = { H: 'ホロビト', W: 'ワザ' };
function raceN(r) { return r ? r + (RACES[r]?.[0] ? '・' + RACES[r][0] : '') : ''; }
const powS = c => (c.k === 'W' ? '+' : '') + c.pow;
const stStr = c => `${COLN[c.c]}${c.cost}・${powS(c)}`;
const subLine = c => [KIND[c.k], COLN[c.c], `コスト${c.cost}`, `パワー${powS(c)}`, c.b ? 'ブースト' : '', c.aff].filter(Boolean).join('・');
function cardInfo(c) {
  const t = { E: '無料で出せる', O: '無料でオーバービートできる', D: '墓地に置いて3枚引ける', L: '手札に加えて1枚引く。ハートが1枚以下なら無料でオーバービートできる' }[c.tr], m = [['収録', c.set.join('、')], ['イラスト', c.grade]].filter(x => x[1]);
  return `<div class="ci${IMG[c.id] ? ' hasimg' : ''}">${IMG[c.id] ? `<div class="cimg" style="${imgCss(c.id)}"></div>` : ''}<div class="t"><b>${esc(c.name)}</b><span class="mute">${esc(c.no)}${c.rar ? ` <span class="tag">${esc(c.rar)}</span>` : ''}</span></div>
<div><span class="tag hc-${esc(c.c)}">${COLN[c.c]}</span><span class="tag">${KIND[c.k]}</span><span class="tag">コスト ${c.cost}</span><span class="tag">パワー ${powS(c)}</span>${c.b ? '<span class="tag">ブースト +2000</span>' : ''}${c.aff ? `<span class="tag">${esc(c.aff)}</span>` : ''}</div>
${c.text ? `<div class="ctext">${esc(c.text).replace(/\n/g, '<br>')}${c.sum ? '<div class="mute fs13">（要約。公式の文はまだ取り込まれていません）</div>' : ''}</div>` : '<div class="ctext mute">効果なし</div>'}${t ? `<div class="swhere">▶ ${TRN[c.tr]}トリガー：${t}</div>` : ''}${ENT[c.id]?.miss?.length ? '<div class="bad fs13">まだ対戦で働かない効果があるかもしれません</div>' : ''}${m.length ? `<div class="mute fs13">${m.map(([k, v]) => `${k}：${esc(v)}`).join('<br>')}</div>` : ''}</div>`;
}
/* 対戦の盤面で使うカード1枚。画像があれば絵だけ、なければ種族の漢字の絵柄 */
function cardH(d, o = {}) {
  const pw = o.pw ?? d.pow, im = IMG[d.id], tag = o.tag || 'button';
  return `<${tag} data-cid="${esc(d.id)}" class="cd ${esc(d.c)} ${esc(d.k)} ${im ? 'im' : ''} ${o.cls || ''}" ${o.attr || ''} ${o.tag ? '' : 'type="button"'} aria-label="${esc(d.n)} コスト${d.cost} パワー${pw}">${im ? `<img src="${im}" alt="">` : ''}<span class="m">${d.k === 'W' ? '技' : esc(RACES[d.r]?.[1] || '妖')}</span><span class="co">${d.cost}</span>${d.b ? '<span class="bs">+</span>' : ''}<span class="nm">${esc(d.n)}</span><span class="pw ${pw > d.pow ? 'up' : ''}">${d.k === 'W' ? '+' : ''}${pw}</span></${tag}>`;
}
/* 上の「保存」ボタン：デッキと記録は自動でアカウントに保存されるので、状態を見る・いま保存する */
function renderWho() {
  const el = $('#who'); if (!el || !ME) return;
  el.innerHTML = `${CFG.env !== 'prod' ? '<span class="envtag">開発用</span>' : ''}<button type="button" id="rnopen" class="who-name" title="表示名を変える">${esc(ME.display_name || ME.login_id)}</button><button type="button" id="bkopen" class="${SY.ok ? '' : 'warn'}">保存</button><button type="button" id="logout">ログアウト</button>`;
  $('#logout').onclick = () => confirmDlg('ログアウトしますか？（デッキと対戦記録はアカウントに残ります）', async () => { await SB.signOut(); store.set(PROF_KEY, null); location.reload(); });
}
function backupDlg() {
  openDlg(`<h3>保存</h3><p class="m0">デッキと対戦記録は、変えるたびにアカウントへ自動で保存されます。同じIDでログインすれば、PCでもスマホでも同じ内容です。</p><p class="mute m0" id="syst">${esc(SY.st)}</p><p class="mute m0">デッキ${DECKS.length}個・対戦記録${RECS.length}件</p><div class="row"><button type="button" class="pri" id="synow">いま保存する</button><button value="x">閉じる</button></div>`);
  $('#synow').onclick = sync;
}
function backupOffer() {}
