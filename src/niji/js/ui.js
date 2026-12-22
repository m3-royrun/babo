/* にじるーむ — ui.js：カードの見せ方（ばぼるーむの 03-ui-common.js の同じ名前の関数を、にじなな用に置きかえる） */
const stStr = c => (c.k === 'C' ? 'チャンネル' : `Lv${c.cost}${c.k === 'L' ? '・' + c.pow : ''}`);
const subLine = c => [KINDN[c.k], CLSN[c.c], c.k === 'C' ? '' : `Lv${c.cost}`, c.k === 'L' ? `パワー${c.pow}` : '', [...c.cl].map(x => COLN[x]).join(''), c.aff].filter(Boolean).join('・');
/* カードの持つ色を、丸で並べる */
const dots = cl => `<span class="cdots" aria-label="色：${[...cl].map(x => COLN[x]).join('・') || 'なし'}">${[...cl].map(x => `<i class="k${x}"></i>`).join('')}</span>`;
function cardInfo(c) {
  const m = [['限定', c.lim], ['収録', c.set.join('、')], ['イラスト', c.grade]].filter(x => x[1]);
  return `<div class="ci${IMG[c.id] ? ' hasimg' : ''}">${IMG[c.id] ? `<div class="cimg" style="${imgCss(c.id)}"></div>` : ''}<div class="t"><b>${esc(c.name)}</b><span class="mute">${esc(c.no)}${c.rar ? ` <span class="tag">${esc(c.rar)}</span>` : ''}</span></div>
<div><span class="tag hc-${esc(c.c)}">${CLSN[c.c]}</span><span class="tag">${KINDN[c.k]}</span>${c.k === 'C' ? '' : `<span class="tag">Lv ${c.cost}</span>`}${c.k === 'L' ? `<span class="tag">パワー ${c.pow}</span>` : ''}${c.cl ? dots(c.cl) : ''}${c.io ? '<span class="tag kw">IRIS ONE</span>' : ''}${c.tags.map(t => `<span class="tag">#${esc(t)}</span>`).join('')}</div>
${c.text ? `<div class="ctext">${esc(c.text).replace(/\n/g, '<br>')}${c.sum ? '<div class="mute fs13">（要約。公式の文はまだ取り込まれていません）</div>' : ''}</div>` : '<div class="ctext mute">効果なし</div>'}${ENT[c.id]?.miss?.length ? '<div class="bad fs13">自動で処理できない効果があります。対戦では「手動で動かす」で補ってください</div>' : ''}${m.length ? `<div class="mute fs13">${m.map(([k, v]) => `${k}：${esc(v)}`).join('<br>')}</div>` : ''}</div>`;
}
/* 対戦の盤面で使うカード1枚。画像があれば絵だけ、なければ名前と色の絵柄 */
function cardH(d, o = {}) {
  const pw = o.pw ?? d.pow, im = IMG[d.id], tag = o.tag || 'button';
  return `<${tag} data-cid="${esc(d.id)}" class="cd c${esc(d.c)} ${esc(d.k)} ${im ? 'im' : ''} ${o.cls || ''}" ${o.attr || ''} ${o.tag ? '' : 'type="button"'} aria-label="${esc(d.n)} レベル${d.cost}${d.k === 'L' ? ` パワー${pw}` : ''}">${im ? `<img src="${im}" alt="">` : ''}<span class="m">${esc([...d.n][0] || '')}</span>${d.k === 'C' ? '' : `<span class="co">${d.cost}</span>`}<span class="nm">${esc(d.n)}</span>${d.k === 'L' ? dots(d.cl) : ''}<span class="pw ${pw > d.pow ? 'up' : ''}">${d.k === 'L' ? pw : KINDN[d.k]}</span></${tag}>`;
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
