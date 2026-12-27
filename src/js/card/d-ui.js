/* デッキを組むカードゲームの共通部分 — d-ui.js：カードの詳細の部品（各ゲームの ui.js の cardInfo が使う）と、バックアップの画面 */
const ciName = c => `<div class="t"><b>${esc(c.name)}</b><span class="mute">${esc(c.no)}${c.rar ? ` <span class="tag">${esc(c.rar)}</span>` : ''}</span></div>`;
const ciTop = (c, cls = '') => `<div class="ci${IMG[c.id] ? ' hasimg' : ''}">${IMG[c.id] ? `<div class="cimg${cls}" style="${imgCss(c.id)}"></div>` : ''}${ciName(c)}`;
const ciText = (c, html = esc(c.text).replace(/\n/g, '<br>'), cls = '') => (c.text ? `<div class="ctext${cls}">${html}${c.sum ? '<div class="mute fs13">（要約。公式の文はまだ取り込まれていません）</div>' : ''}</div>` : '<div class="ctext mute">効果なし</div>');
/* 収録・イラストなど [見出し, 文] */
const ciMeta = m => (m.length ? `<div class="mute fs13">${m.map(([k, v]) => `${k}：${esc(v)}`).join('<br>')}</div>` : '');
/* 「設定」のバックアップ：自動でアカウントに保存されるので、状態を見る・いま保存する */
function backupDlg() {
  openDlg(`<h3>バックアップ</h3><p class="m0">デッキと対戦記録は、変えるたびにアカウントへ自動で保存されます。同じIDでログインすれば、PCでもスマホでも同じ内容です。</p><p class="mute m0" id="syst">${esc(SY.st)}</p><p class="mute m0">デッキ${DECKS.length}個・対戦記録${RECS.length}件</p><div class="row"><button type="button" class="pri" id="synow">いま保存する</button><button value="x">閉じる</button></div>`);
  $('#synow').onclick = sync;
}
function backupOffer() {}
