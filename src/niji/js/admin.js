/* にじるーむ — admin.js（管理者用だけ）：カード一覧・編集・画像・取り込み/書き出し・点検・自己テスト・プレイ学習
 * デッキ配布・更新履歴・ログは、ばぼるーむの管理者用と同じファイルを使う */

/* ========== 編集 ========== */
const FXHELP = [['タイミング（前につけて「:」。ターン1回は「!:」）', TIMING, k => (k === 'tr' ? 'trRG:' : k + ':')], ['条件（後ろに「>」、「&」でつなぐ。「!」をつけると逆）', CONDN, k => k], ['対象（動きの後ろに [ ] で。「.」でつなぐ）', FILT, k => k], ['いつも働く動き', STATN, k => k], ['タイミングつきの動き（「,」その後、「/」こうした場合、末尾「?」してもよい）', ACTN, k => k]];
const say1 = v => { try { return typeof v === 'string' ? v : v(3, ''); } catch { return ''; } };
const needN = v => typeof v === 'function' && /\$\{\+?n/.test(v.toString());
const helpH = () => `<details class="fxh"><summary>効果コードの書き方</summary><p>効果は「タイミング:条件&amp;条件&gt;動き」を「;」でつないで書きます。たとえば <code>BLOCK;enter:niji5&gt;draw1</code> は「ブロッカー。登場時、自分のにじエリアが5枚以上なら1枚引く」、<code>win!:disc1?/tate[me]</code> は「バトル勝利時・ターン1回、手札1枚をログに置いてもよい。こうした場合、このカードをタテにする」です。</p>${FXHELP.map(([h, o, f]) => `<b>${h}</b><table class="ltab">${Object.entries(o).map(([k, v]) => `<tr><td><code>${esc(f(k))}${o !== FILT && needN(v) ? '3' : ''}</code></td><td class="tl">${esc(say1(v))}</td></tr>`).join('')}</table>`).join('')}</details>`;
function cardErr(c) {
  const e = fxErrors(c.fx).slice();
  if (!idOk(c.id)) e.push('番号は NJ-BP01-001 のように書いてください'); if (!c.n || c.n.length > 40) e.push('名前を40文字以内で入れてください');
  if (!KINDN[c.k]) e.push('種類が L・E・S・C ではありません'); if (!clsOk(c.c)) e.push('クラスは S・L・C・T（2つなら ST のように、この順）で書いてください'); if (!(c.cost >= 0 && c.cost <= 20)) e.push('レベルが0〜20ではありません'); if (!(c.pow >= 0 && c.pow <= 50000)) e.push('パワーが0〜50000ではありません');
  if (!/^R?O?Y?G?B?I?V?$/.test(c.cl)) e.push('色は ROYGBIV の順で書いてください'); if (c.tg.length > 120 || c.lim.length > 80) e.push('タグか限定が長すぎます'); return e;
}
function editCard(id) {
  const c = id ? { ...BY[id] } : { id: 'NJ-BP01-001', n: '', k: 'L', c: 'S', cost: 1, pow: 4000, cl: 'R', tg: '', lim: '', io: 0, fx: '' }, base = !!MA.cards[id], E = ENT[id] || {};
  const s = (k, l, o) => `<label>${l}<select id="e-${k}">${o.map(([v, t]) => `<option value="${esc(v)}"${String(c[k]) === v ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`, i = (k, l, a = '') => `<label>${l}<input id="e-${k}" value="${esc(c[k])}" ${a}></label>`;
  openDlg(`<h3>${id ? 'カードを編集' : '新しいカード'}</h3>${id && IMG[id] ? `<div class="edimg" style="${imgCss(id)}"></div>` : ''}<div class="cols2">${i('id', '番号', (id ? 'readonly ' : '') + 'maxlength="16"')}${i('n', '名前', 'maxlength="40"')}${s('k', '種類', Object.entries(KINDN))}${s('c', 'クラス', CLS_ALL.map(v => [v, clsN(v)]))}${i('cost', 'レベル', 'type="number" min="0" max="20"')}${i('pow', 'パワー', 'type="number" min="0" max="50000" step="1000"')}${i('cl', '色（ROYGBIV の順）', 'maxlength="7" autocapitalize="characters"')}${i('tg', 'タグ（空白区切り・#なし）', 'maxlength="120"')}${i('lim', '限定（例：同じ#）', 'maxlength="80"')}${s('io', 'IRIS ONE', [['0', 'いいえ'], ['1', 'はい（1枚まで）']])}</div>
<label>効果コード<input id="e-fx" maxlength="300" autocapitalize="off" autocomplete="off" spellcheck="false" value="${esc(c.fx)}"></label><label>効果の文（公式の文。アプリにはこのまま出ます）<textarea id="e-tx" rows="4" maxlength="1500">${esc(E.tx || '')}</textarea></label><div id="e-out" class="ctext"></div>${helpH()}<label>カード画像<input type="file" id="e-img" accept="image/*"></label>
<div class="row"><button type="button" class="hot" id="e-ok">保存</button><button value="x">やめる</button>${id && BY[id].edited ? `<button type="button" class="ng" id="e-rs">${base ? '公開中の内容に戻す' : '削除'}</button>` : ''}${id && base ? '<button type="button" class="ng" id="e-rm">削除</button>' : ''}</div>`);
  const get = () => parseCardLine(CARD_KEYS.map(k => $('#e-' + k).value.replace(/\|/g, '')).join('|')), out = $('#e-out');
  const pv = () => { if (!$('#e-id')) return []; const g = get(), e = cardErr(g); out.innerHTML = e.length ? `<span class="bad">${e.map(esc).join('<br>')}</span>` : descFx(g).map(t => '・' + esc(t)).join('<br>') || '効果なし'; return e; }, done = t => { saveDR(); buildDB(); dlg.close(); adminDraw(); if (t) toast(t); };
  dlgf.oninput = pv; pv();
  $('#e-ok').onclick = async () => {
    if (pv().length) return toast('赤い文字のところを直してください'); const g = get(), f = $('#e-img').files[0]; if (!id && BY[g.id]) return toast('その番号はもう使われています');
    putCard(g, { ok: 1, miss: undefined, tx: $('#e-tx').value.replace(/\r/g, '').trim() }); if (f) try { await putImg(g.id, await shrinkImg(f)); } catch { toast('画像を読み込めませんでした'); } done('下書きに保存しました');
  };
  if ($('#e-rs')) $('#e-rs').onclick = () => { delete DR.cards[id]; done(); loadImgs(); };
  if ($('#e-rm')) $('#e-rm').onclick = () => confirmDlg(`《${c.n}》を消しますか？公開すると、全員のアプリから消えます。`, () => { setEnt(id, null); hideImg(id); saveDR(); buildDB(); adminDraw(); });
}

/* 共通の管理画面（card/d-admin.js）に渡す、このゲームだけの値 */
const AD = {
  eg: 'NJ-BP01-001', list: '公式のカード検索', first: '先攻',
  line: '番号|名前|種類 L E S C|クラス S L C T（2つなら ST）|レベル|パワー|色 ROYGBIV|タグ（空白区切り）|限定|IRIS ONE 1か0|効果コード',
  idOf: s => { const m = /NJ[-_]([a-z0-9]+)[-_](\d{2,3})/i.exec(s); return m && `NJ-${m[1]}-${m[2]}`.toUpperCase(); }, // ファイル名 → 番号
};
